# http-demo

用 tap 写的 Web 框架

```sh
tap build
./build/http-demo            # Windows: build\http-demo.exe
PORT=9000 ./build/http-demo  # 换端口
```

启动后：

```sh
curl -i http://127.0.0.1:8080/
curl -i http://127.0.0.1:8080/hello/%E4%BD%A0%E5%A5%BD
curl -i http://127.0.0.1:8080/users/42
curl -i 'http://127.0.0.1:8080/search?q=http%20server'
curl -i -X POST --data 'ping' http://127.0.0.1:8080/echo
curl -i -X DELETE http://127.0.0.1:8080/users/42
```

## 分层

| 文件 | 职责 | 依赖 |
|---|---|---|
| `src/text.tp` | 字节级字符串工具：split / trim / find / URL 解码 / 大小写 | std.vec、std.string_builder |
| `src/http.tp` | 报文层：`Request` / `Response` / `Connection`，解析与序列化 | std.net（只用到 send/recv） |
| `src/router.tp` | 路由表：方法 + 模式匹配 + 参数提取 | http |
| `src/server.tp` | 监听、accept、连接循环、日志 | http、router、std.net |
| `src/dot_env.tp` | 配置：解析 `.env`，进程环境 > .env > 默认值 三级查找 | std.fs、std.env、std.string |
| `src/db.tp` | MySQL：读 `.env` 的 `DB_*` 建连、启动建表、SQL 字面量转义 | tap-mysql、dot_env |
| `src/auth.tp` | 注册 / 登录 / 登出 / 当前用户（`/api/*` 处理函数） | db、http、std.json |
| `src/main.tp` | 演示应用：只写「有哪些路由」和「每个路由做什么」 | 全部 |

依赖是单向的：`main → server → router → http → text`（配置从 main 侧进）。`http`
不认识 router，所以报文层可以脱离网络单测 —— `tests/` 就是这么做的。

## 本地配置：.env

服务启动时读包根的 `.env`（不进版本控制，模板见 `.env.example`）。查找优先级：

```tap
let cfg: Vec<Entry> = dot_env.load(".env");          // 文件不存在 → 空表
let host: String = dot_env.lookup(&cfg, "HOST", "127.0.0.1");
let port: u16 = 8080;
let port_text: String = dot_env.lookup(&cfg, "PORT", "");   // 进程环境 > .env > 默认
```

支持 `KEY=value`、双引号（处理 `\n \t \r \" \\` 转义）、单引号（字面量）、行首
`export` 前缀、整行 `#` 注释、CRLF 和记事本的 UTF-8 BOM。刻意不做的：行内注释
（URL 里的 `#` 不该被吃掉）、多行值、`${VAR}` 插值。格式错误报 `Err` 带行号，
main 拿到解析错误直接退出。

不把 KEY/VALUE 注入回进程环境：tap 没有平台条件编译，`setenv` / `_putenv_s`
没法两边都链接；对单一入口的程序，`lookup()` 的三级查找效果等价。

## 登录注册

页面在 `public/`：`index.html`（登录状态）、`login.html`、`register.html`，样式在
`public/css/style.css`，脚本在 `public/js/`（每页一个），图片在 `public/img/`。
静态资源走**统一入口**：`app.static("/public", &static_files)` 挂载目录前缀，
`main.tp` 的 `static_files` 把剩余路径（`request.param("path")`）当相对 `public/` 的
文件路径，按扩展名给 Content-Type（html / css / js / json / svg / png / jpg / gif /
webp / ico / woff 等，不认识的当二进制流）；首页 `/` 单独指向 `public/index.html`。
路径校验拒绝 `..`、`.`、空段和反斜杠（目录穿越返回 400）。

接口（JSON in / JSON out，`auth.tp`）：

| 方法与路径 | 请求体 | 成功 | 失败 |
|---|---|---|---|
| `POST /api/register` | `{"username","password"}` | 201 `{"ok":true,"user":{id,username,role}}` | 400 参数不合法 / 409 用户名已存在 |
| `POST /api/login` | `{"username","password"}` | 200 + `Set-Cookie: sid=…`（HttpOnly，7 天） | 401 用户名或密码错 |
| `POST /api/logout` | — | 200，删会话并清 cookie | — |
| `GET /api/me` | —（带 cookie） | 200 `{"ok":true,"user":{…}}` | 401 未登录 |

数据存在 MySQL（`http_demo` 库，连接参数来自 `.env` 的 `DB_*`）：

- 启动时 `db.ensure_schema()` 自动建表（`CREATE TABLE IF NOT EXISTS`），表结构见
  `docs/db.sql`：`user`（id / username / password / role / create_time / update_time）
  和 `session`（token / user_id / expires_at）。
- 密码不存明文：`user.password` 存 `盐$SHA2(盐:密码, 256)`，盐 16 位随机十六进制，
  哈希在 MySQL 侧算（tap 没有密码学库）。登录失败统一返回同一句话，不区分用户名
  不存在还是密码错。
- 会话：登录生成随机 token 写 `session` 表，浏览器只拿 HttpOnly cookie；登出删行，
  过期判断走数据库的 `NOW()`；登录时顺手清理过期会话。
- 单线程服务器，每个请求建一次 MySQL 连接（`Conn` 的 Drop 自动关闭），没有连接池。
- SQL 用文本协议 + `db.escape()` 拼字面量（tap-mysql 预处理语句还没做）；这是演示级
  边界，生产要换 `MYSQL_STMT` 预处理 + bcrypt/argon2。

运行期需要 `libmariadb.dll` 在 `PATH` 上（MSYS2 UCRT64 的 `ucrt64/bin`），以及
MySQL 已启动、`.env` 里配好 `DB_*`。启动时连不上数据库会直接报错退出。

## 怎么写一个路由

处理函数签名固定为 `*fn(&Request, &mut Response)`：

```tap
fn hello(request: &Request, response: &mut Response) {
    let name: String = request.param("name");
    response.reply_plain(200, "hello, " + name + "!\n");
}

fn main(): i32 {
    let app: Router = router.new();
    app.get("/hello/:name", &hello);
    return server.serve("127.0.0.1", 8080, app, false);
}
```

- `:name` 是参数段，匹配到的值进 `request.params`，用 `request.param("name")` 取
- 静态资源用 `app.static("/public", &handler)` 挂载目录前缀（不是模式语法）：普通
  路由优先匹配，都没命中才轮到静态挂载，剩余路径进 `request.param("path")`，非 GET
  给 405 + `Allow: GET`
- `*` 作为方法名表示「任意方法」
- 路径能匹配但方法不行 → **405 + `Allow` 头**；路径也不匹配 → **404**

## 报文层的 API

```tap
request.header("content-type")     // 头，大小写不敏感
request.param("id")                // 路由参数
request.query_value("q")           // query 参数，值已 URL 解码
request.wants_keep_alive()         // 这条连接要不要复用

response.header("allow")           // 响应头
response.set_header("Location", "/")
response.reply_plain(200, "ok")    // 就地填 status / Content-Type / body
response.reply_html(...)   response.reply_json(...)
response.build(keep_alive)         // 序列化成线上字节

conn.read_request()                // 读一个完整请求 → ReadOutcome
conn.send(&response, keep_alive)   // 写回去，处理「一次发不完」
conn.close()

// 没有接收者的构造入口仍是模块函数（tap 还不支持 Response.new()）
http.new_response(200)  http.plain(404, "...")  http.html(...)
http.json_response(...)  http.redirect("/")  http.empty(204)
http.parse_head(head)   http.connect(socket)   http.status_text(404)
```

`Content-Length` 一律由 `response.build()` 按 body 长度算，调用方不用也不能自己写。
204 / 304 不写 `Content-Length` 也不发 body（RFC 7230 §3.3.2）。

## 测试

```sh
tapm test        # 或 TAPM=/path/to/tapm TAP=/path/to/tap tapm test
```

用例是普通 tap 文件，断言库在 `tests/lib.tp`：

| 用例 | 覆盖 |
|---|---|
| `tests/text_utils.tp` | 切分（保留空段）、trim、查找、URL 解码、大小写 |
| `tests/http_request.tp` | 请求行/头解析、query 取值、keep-alive 判定、响应序列化、坏报文 |
| `tests/routing.tp` | 参数段匹配、段数不符、404 / 405 分派与 `Allow` 头 |

> 用例文件名不能和 `src/` 里的模块同名（`tests/text.tp` 会让 `import text;` 解析到用例
> 自己，报 `entry file cannot import itself`），所以是 `text_utils.tp` / `routing.tp`。

## 已知限制

- **不支持 chunked、100-continue、gzip、multipart**。请求体只按 `Content-Length` 收，
  其余每一种都要额外的状态机，这个「简单框架」没有实现。
- **keep-alive 默认关闭**。`std.net` 没有超时也没有 poll，`receive` 是纯阻塞的；单线程下
  一条「活着但不发请求」的连接会把整个服务锁死（浏览器常这么干）。要复用连接就用
  `KEEP_ALIVE=1` 启动，代价是并发客户端会互相排队。
- **没有并发**。一次处理一个连接，慢请求会挡住后面所有人。要做并发得先给 `std.net`
  加非阻塞 + 事件循环，不是在这里堆线程。
- **存进结构体的函数指针不能直接调**。`route.handler(req, res)` 编不过，要先
  `let h: *fn(&Request, &mut Response) = route.handler; h(req, res)`。
  字段类型是函数指针时，调用点只认标识符，不认字段访问。
- **没有接收者的关联函数调不了**。`impl Response` 里写 `fn new(...)` 也白写 ——
  `Response.new()` 这条语法还不存在，构造器只能当模块函数（`http.new_response`）。
  所以 impl 里只放带 `self` 的方法。
