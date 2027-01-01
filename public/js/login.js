// 登录页：提交表单到 POST /api/login，成功后回首页。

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
    if (!username || !password) {
        showError('请输入用户名和密码');
        return;
    }
    submit.disabled = true;
    submit.textContent = '登录中…';
    try {
        const res = await fetch('/api/login', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
            showError(data.error || '登录失败，请稍后重试');
            return;
        }
        location.href = '/';
    } catch (err) {
        showError('网络异常，请稍后重试');
    } finally {
        submit.disabled = false;
        submit.textContent = '登录';
    }
});
