// 注册页：提交表单到 POST /api/register，成功后再调 /api/login 自动登录并回首页。

const form = document.getElementById('form');
const errorBox = document.getElementById('error');
const submit = document.getElementById('submit');

function showError(message) {
    errorBox.textContent = message;
    errorBox.classList.add('show');
}

form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.classList.remove('show');
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;
    const confirm = document.getElementById('confirm').value;
    if (!username || !password) {
        showError('请填写用户名和密码');
        return;
    }
    if (password !== confirm) {
        showError('两次输入的密码不一致');
        return;
    }
    submit.disabled = true;
    submit.textContent = '注册中…';
    try {
        const res = await fetch('/api/register', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
            showError(data.error || '注册失败，请稍后重试');
            return;
        }
        // 注册成功直接登录，省一步输入。
        await fetch('/api/login', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password }),
        });
        location.href = '/';
    } catch (err) {
        showError('网络异常，请稍后重试');
    } finally {
        submit.disabled = false;
        submit.textContent = '注册';
    }
});
