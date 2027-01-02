# tap 语言短板反馈

> 来源：2027-01-02 在 `http-demo` 上实现 `.env` 读取、MySQL 登录注册、修改密码、
> 静态资源挂载、multipart 文件上传与头像更换、`std.bytes.Bytes` 改造时的实际体验。
> 每条都带当天踩到它的具体位置，方便对照复现。按「语言 / 标准库 / 编译器与工具链」
> 分类，文末有优先级建议。
>
> 状态图例：✅ 已解决（最新 tap 已支持，demo 已切换）｜🟡 部分解决｜— 未解决。
> 状态按 2027-01-03 复测（tap `de7cff2`、tapm 0.1.0）更新。

## 一、语法与类型系统

| # | 短板 | 当天证据 | 状态 |
|---|---|---|---|
| 1 | **没有 `Type::new()` 关联函数调用语法**：构造器只能写成模块函数，`impl` 里只能放带 `self` 的方法 | `Response.new()` 不可用，只能 `http.new_response(...)`；`router.new()`、`vec.new<T>()` 同理（`src/http.tp`、`src/router.tp`） | ✅ 已解决（最新 tap 支持泛型关联函数，demo 已切换） |
| 2 | **结构体字段里的函数指针不能直接调用**：要先拷到局部变量再调 | `route.handler(request, response)` 编不过，必须 `let handler: *fn(&Request, &mut Response) = route.handler; handler(request, response)`（`src/router.tp` 的 `dispatch` / `dispatch_static`） | ✅ 已解决（`Route.handler(...)` 直接调用可编译运行，含 `&Route` 与引用参数；demo 已改为直接调用） |
| 3 | **全局 `const` 不支持表达式**：字符串拼接初始化报类型不匹配，只能改成函数每次拼 | `user_table_sql()`、`session_table_sql()`（`src/db.tp`）、`avatar_relative_dir()` / `avatar_public_dir()`（`src/avatar.tp`）——注释里都写了「const 不能拼接」 | ✅ 已解决（`const` 字符串拼接可编译；demo 已改回 `USER_TABLE_SQL` / `SESSION_TABLE_SQL` / `AVATAR_*_DIR` 常量） |
| 4 | **`match` 表达式与语句形式割裂**：表达式形式的分支只能写值，带 `return` / 多语句的块必须用语句形式；语句形式又得先声明默认值、再在分支里赋值 | `auth.tp` 里大量 `let x: String = ""; match (...) { Result.Ok(v) => { x = v; } ... }`；`multipart.tp` 的错误分支只能 `vec.free(parts); return Err(...)` | ✅ 已解决（表达式分支可写多语句块，末尾表达式为分支值，`return` 可提前离开；demo 已用表达式 match 扁平化 `auth` / `avatar` 等处的嵌套） |
| 5 | **`Result` 构造要重复完整类型参数** | `Result<Vec<Part>, String>.Err(...)` / `.Ok(parts)` 反复出现在 `src/multipart.tp`、`src/db.tp` | ✅ 已解决（有目标类型时 `Result.Ok(1)` / `Result.Err("bad")` 自动推断） |
| 6 | **索引与长度的整数类型不统一**：`len()` 是 `uint`，`find()` / `parse_i64()` 是 `i64`，切片下标是 `uint`，转换噪音大 | `src/http.tp`（`head_end as uint + 4`）、`src/multipart.tp`（`first as uint`、`data_end as uint`）、`src/auth.tp`（`mark as uint + 1`） | ✅ 基本解决（整数之间支持隐式转换，`let n: i64 = text.len()`、`slice(0, index)` 均可编译，demo 已清理大部分转换；遗留：结构体字段访问结果传给窄/宽整数形参仍报类型不匹配，如 `parse.format_i64(self.status)` 需保留 `self.status as i64`） |
| 7 | **`String.slice` 越界直接 `exit(1)`**：是运行时 panic 而不是 `Result`，解析不可信输入时每处都得自己先保证边界 | `runtime.c` 的 `__tap_string_slice`；`http.tp` / `multipart.tp` 里所有 slice 前都要手工判断下标 | —（复测仍以状态 1 终止，stderr 打印 `String slice out of bounds: ...`） |
| 8 | **`is_err(x)` 会 move 掉 `Result`**：判错后原值不能再用，只能一次 `match` 同时判错并取值 | `src/db.tp` 的 `connect()` 端口解析、`src/avatar.tp` 的 `upload()` | ✅ 已解决（`is_err(r)` 之后 `r` 仍可继续传给 `unwrap_or`） |
| 9 | **没有「缺失 / 可空」的表达**：所有「没有」都用空串 `""` 或 `-1` 表示，空值和不存在无法区分，全靠约定 | `request.param()` / `query_value()` / `cookie_value()` 返回空串；`multipart.find_part()` 返回 `-1`；`user.avatar` 空串表示没头像 | —（仍无内建 / 标准库 `Option`，报 `undefined generic struct type 'Option'`；可自行定义泛型枚举） |
| 10 | **没有平台条件编译**：`setenv` / `_putenv_s` 跨平台链接不过，`dot_env` 无法把变量注入进程环境，只能做 `lookup()` 三级查找 | `src/dot_env.tp` 顶部注释；`README.md`「本地配置」一节 | —（`#[cfg(...)]` 仍报 `unknown attribute 'cfg'`，只有 `used` / `section` / `align`） |
| 11 | **可变全局不能含 `String`**：模块内无法做配置缓存 | `dot_env` 每次请求都要重新 `load(".env")`（`src/db.tp` 的 `connect()`） | ✅ 已解决（顶层 `let` 可变全局可持有并修改 `String`） |
| 12 | **缺少字符串插值 / 模板，也没有结构化 JSON builder**：拼 JSON 全靠 `+`、`parse.format_i64`、`json.escape_quoted` 手工组合（`std.json` 只有转义辅助 `escape` / `append_quoted`），转义漏一处就是注入或坏报文 | `src/auth.tp` 的 `user_json()` / `reply_error()`、`src/avatar.tp` 的响应拼装 | 🟡 部分解决（`std.json.Builder` 可用，demo 已切换；普通字符串表达式仍不支持插值，`"hello {name}"` 原样输出，仅 `print` 模板可捕获变量） |
| 13 | **`String` 语义上是 UTF-8 文本，实际能装任意字节**：`read_text` 不校验、可含 NUL、`slice` 按字节、`char_count` 按码点——容易误用 | 上传功能第一版把图片二进制放进 `String`，当天后来整体改成 `std.bytes.Bytes`（`src/http.tp` 的 `Request.body`、`src/multipart.tp` 的 `Part.data`） | —（复测 `fs.read_text` 仍对非法 UTF-8 / NUL 字节返回 Ok） |

## 二、标准库

| # | 短板 | 当天证据 | 状态 |
|---|---|---|---|
| 14 | **容器只有 `Vec`**：没有 `HashMap` / `HashSet`，headers / params / query / cookie 全是线性扫 `Vec` | `Request.header()`、`param()`、`query_value()`（`src/http.tp`）、`cookie_value()`（`src/auth.tp`） | ✅ 已解决（`std.hashmap` / `std.hashset` 已提供；demo 小规模仍用 `Vec`） |
| 15 | **没有 JSON 解析器**：`std.json` 只有转义 / 反转义（`escape`、`unescape`、`append_escaped`、`append_quoted`），没有 `parse` | `src/auth.tp` 手写 `json_string()` 平铺提取（不认嵌套、数字、布尔、重复键），注释里写明「演示级的够用解析」 | ✅ 已解决（`std.json.parse` / `Document`，demo 已切换） |
| 16 | **没有密码学与安全随机**：无 SHA-256 / bcrypt / argon2，`std.random` 只有 `random(max)` | 盐、会话 token、头像文件名随机串都借 MySQL 的 `UUID()` / `RAND()` / `SHA2()` 生成（`src/auth.tp`、`src/avatar.tp`） | ✅ 已解决（`std.sha256`、`std.random.secure_hex`；demo 已本地生成） |
| 17 | **没有日期时间模块**：`std` 里只有 `thread.sleep_ms` | 会话过期、`create_time` / `update_time` 全交给 MySQL 的 `NOW()` / `DATE_ADD`（`src/auth.tp`） | ✅ 已解决（`std.time` 已提供；demo 会话过期仍交给 MySQL） |
| 18 | **`Bytes` 工具不完整**：没有 `find`；没有 `extend(Bytes)` / `extend(&[u8])`（只能 `extend(String)`）；不能从 `&[u8]` 直接构造（只能 `from_string` 或逐字节 `push`） | `src/multipart.tp` 手写 `find_bytes()` 在 `&[u8]` 上扫、`slice_bytes()` 逐字节 `push` 复制 | ✅ 基本解决（`find_slice` / `extend_slice` / `extend_bytes` / `from_slice` / `as_slice`；缺切片区间语法，`multipart` 保留手写 `find_bytes`） |
| 19 | **文本工具散在三处**：`String` 内建（`len`/`byte_at`/`slice`/`find`/`trim`/`contains`…）、`std.string`（`split`/`lines`/`join`）、自写 `src/text.tp`（保留空段的 split、带偏移的 find、URL 解码、忽略大小写比较）；`String.find` 没有 from 偏移版本，`text.find` 用 slice 比较在长串上是 O(n·m) 分配 | `src/text.tp` 整个文件；`src/http.tp` 用 `text.find` 找 `\r\n\r\n` | ✅ 已解决（`String.find_from` 已内建，`src/text.tp`、`tests/text_utils.tp` 已删除） |
| 20 | **fs 细节**：`make_dir` 只建一级；没有递归建目录 / 递归删除（`remove_entry` 只删文件或空目录） | `avatar.ensure_storage()` 必须分两次 `make_dir`（`public/uploads`、`public/uploads/avatars`） | ✅ 已解决（`std.fs.make_dir_all` / `remove_dir_all` 已提供，`ensure_storage` 已改用） |
| 21 | **常用编解码缺失**：Base64、URL 编码、multipart、正则都没有 | `src/text.tp` 手写 `decode()`；`src/multipart.tp` 整个自研 | 🟡 部分解决（`std.base64`、`std.string.url_encode` / `url_decode` 已提供；正则仍缺，multipart 自研） |

## 三、编译器与工具链

| # | 短板 | 当天证据 | 状态 |
|---|---|---|---|
| 22 | **LLVM IR 验证 bug**：在短路 `&&` 条件里调用返回 `String` 的函数触发 `Instruction does not dominate all uses`，报错只给 IR、没有源码位置 | `avatar.ensure_storage()` 第一版 `if (uploads != 0 && !fs.is_dir(avatar_public_dir()))` 编不过；改成「先存局部变量 + 嵌套 `if`」绕过。触发条件未最小化，属于一次观察 | ✅ 已解决（同形态 `uploads != 0 && !fs.is_dir(target_path())` 可编译运行） |
| 23 | **构建失败诊断不明确**：只报 `failed to generate executable`，不提示是输出 exe 被运行中的进程占用 | 当天两次靠 `tasklist` / `taskkill` 才发现；README 和记忆日志里都专门记了这条排查经验 | ✅ 已解决（`run_link.c` 对输出文件被占用给出提示；链接失败还会列出 requested libraries 与排查建议） |
| 24 | **tapm 不传递依赖的 `[build] libraries`**：下游要重复声明链接库 | `tap.toml` 里自己写 `libraries = ["mariadb"]`；`tap-mysql` 的 README 也把这条写成约定 | ✅ 已解决（tapm 收集依赖包的 `libraries` / `library_dirs`；http-demo 的 `tap.toml` 未声明库，构建仍自动带出 `-lmariadb -lsqlite3`） |
| 25 | **Windows 无符号链接权限时整包复制依赖**：快照语义（上游改动不自动反映），且不排除 `.tmp` 等大目录 | `packages/mysql` 复制了 `../tap-mysql`，连 134 MB 的 `.tmp` 一起复制 | —（`install.tp` 的 `copy_tree` 仍逐个复制全部条目，未过滤 `.tmp`） |
| 26 | **没有内置测试框架**：断言库要自己写；测试文件不能与被测模块同名（`entry file cannot import itself`），只能改名 | `tests/lib.tp` 的 `Case`；`tests/multipart_parse.tp`、`tests/dot_env_parse.tp` 的命名 | 🟡 部分解决（内建 `assert(cond, msg)` 语句已可用，demo 已删除 `tests/lib.tp` 全面改用 `assert`；同名测试文件仍报 `entry file cannot import itself`） |

## 不算短板（澄清）

- **`?` 错误传播运算符是有的**：`parser.c` 把后缀 `?` 解析成 `TryNode`，失败时从当前函数提前返回 `Err`。
  当天 helper（`verify_password`、`first_cell`、`db.ensure_schema` 等）全写成了 `match`，属于代码风格，不是语言缺失。
- **`Vec<Part>`（含 `Bytes`）不能 `get` 只能 `get_ref`、`Bytes` 有 `Drop` 不可 `Copy`**：所有权设计本身是合理的，
  只是让 `multipart.find_part()` 只能返回下标，调用方多写一步 `vec.get_ref`。

## 优先级建议

**改动小、收益大**

1. `Bytes` 补齐：`find`（字节查找）、`extend(Bytes)` / `extend(&[u8])`、`from_slice(&[u8])`（对应 #18）。✅ 已完成
2. `String.find` 增加偏移参数（或 `std.string` 提供 `index_of_from`），避免手写 `text.find` 的 O(n·m) 分配（#19）。✅ 已完成（`String.find_from`）
3. `const` 支持字符串拼接等常量表达式（#3）。✅ 已完成
4. 构建失败时把「输出文件被占用」等常见原因写进错误信息（#23）。✅ 已完成
5. 修掉短路的 `&&` / `||` 里函数调用触发的 LLVM IR 验证失败，并给出来源行号（#22）。✅ 已完成

**中等投入**

6. `std.collections`：`HashMap` / `HashSet`（#14）。✅ 已完成
7. `std.json` 解析器 + builder（#15、#12）。✅ 已完成
8. `std.fs` 递归 `make_dir` / 递归删除（#20）。✅ 已完成（`make_dir_all` / `remove_dir_all`）
9. `match` 允许表达式形式的分支写块、或给 `match` 加返回值语义（#4）。✅ 已完成
10. `String.slice` 越界走 `Result` 或可捕获错误，而不是直接 `exit(1)`（#7）。未完成

**需要设计取舍**

11. 可空 / 缺失的表达（`Option` 或 `?` 类型）（#9）。未完成
12. 平台条件编译（`cfg(target_os)` 之类），解决 `setenv` 等跨平台差异（#10）。未完成（#11 可变全局 `String` 已解决）
13. 标准库补日期时间、SHA-256 / 安全随机、Base64 / URL 编码（#16、#17、#21）。🟡 日期时间、SHA-256/安全随机、Base64/URL 已完成；正则仍缺
14. `Result` 类型参数推导 / 简写，减少 `Result<Vec<Part>, String>.Err(...)` 噪音（#5）。✅ 已完成（目标类型推断）

## 后续更新（2027-01-02 晚，按最新 tap 重构后）

最新编译器和标准库已补齐大部分短板，http-demo 也同步做了重构：

| 原编号 | 现状 |
|---|---|
| #1 | 已支持关联函数：`Vec.new()` / `Router.new()` / `Response.new()` / `Connection.new()`，demo 已切换（测试已改用内建 `assert`，不再需要 `Case.new()`） |
| #12 | `std.json.Builder` 可用，`auth` / `main` / `avatar` 的 JSON 响应改走 builder；字符串表达式插值仍缺 |
| #14 | `std.hashmap` / `std.hashset` 已提供；demo 的 header/param 仍是小规模线性扫 `Vec` |
| #15 | `std.json.parse` / `Document` 可用，`auth` 已删掉手写 `json_string()` |
| #16 | `std.sha256`、`std.random.secure_hex` 可用，盐/哈希/会话 token/头像随机串全部本地生成，不再绕 MySQL |
| #17 | `std.time` 可用；会话过期仍交给 MySQL `NOW()` |
| #18 | `Bytes` 已有 `find_slice` / `extend_slice` / `extend_bytes` / `from_slice` / `as_slice`（`&[u8]` 子切片语法仍缺，multipart 保留手写 `find_bytes`） |
| #19 | `String.find_from` 已内建；`src/text.tp` 与 `tests/text_utils.tp` 已删除，改用 `std.string` / `String` 方法 |
| #20 | `std.fs.make_dir_all` / `remove_dir_all` 可用；`avatar.ensure_storage()` 已改用 `make_dir_all` |
| #21 | `std.base64`、`std.string.url_encode/decode` 已提供；multipart 仍自研 |

## 2027-01-03 复测结论

用最新 tap `de7cff2` / tapm 0.1.0 对当时仍保留的条目逐项写了最小探针（临时目录 `/tmp/tap-probes`）：

- **新确认已解决**：#2（结构体字段函数指针可直接调用，含 `&Route`）、#3（`const` 字符串拼接）、#4（`match` 表达式块分支）、#5（`Result.Ok/Err` 推断）、#6（整数隐式转换）、#8（`is_err` 不再 move）、#11（顶层可变全局含 `String`）、#22（短路 `&&` 调用返回 `String` 的函数）、#23（输出文件占用提示与链接失败诊断）、#24（tapm 传递依赖链接库）。
- **部分解决**：#12（`json.Builder` 可用，字符串插值仍缺，`"hello {name}"` 原样输出）、#21（Base64 / URL 编解码可用，正则仍缺）、#26（内建 `assert` 语句可用，demo 已删除 `tests/lib.tp` 改用 `assert`；同名测试文件仍报 `entry file cannot import itself`）。
- **仍未解决**：#7（`String.slice` 越界以状态 1 终止，打印 `String slice out of bounds: ...`）、#9（无 `Option`，报 `undefined generic struct type 'Option'`）、#10（`#[cfg(...)]` 报 `unknown attribute 'cfg'`）、#13（`fs.read_text` 仍接受非法 UTF-8 / NUL 字节）、#25（`copy_tree` 仍不过滤 `.tmp`）。
- **已解决并保持**：#1、#14、#15、#16、#17、#18、#19、#20。

仍保留的短板：#7 String.slice 越界 panic、#9 缺失/可空表达、#10 平台条件编译、#13 String 字节语义、#25 Windows 回退复制未过滤 `.tmp`；部分解决：#12 字符串插值、#21 正则、#26 测试框架。
