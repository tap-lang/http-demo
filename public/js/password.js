// 修改密码页：提交表单到 POST /api/password，成功后回首页（当前会话已换新 cookie）。

const form = document.getElementById('form');
const errorBox = document.getElementById('error');
const successBox = document.getElementById('success');
const submit = document.getElementById('submit');

function showError(message) {
    errorBox.textContent = message;
    errorBox.classList.add('show');
}

form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.classList.remove('show');
    const oldPassword = document.getElementById('old_password').value;
    const newPassword = document.getElementById('new_password').value;
    const confirm = document.getElementById('confirm').value;
    if (!oldPassword || !newPassword) {
        showError('请填写当前密码和新密码');
        return;
    }
    if (newPassword.length < 6 || newPassword.length > 64) {
        showError('新密码长度需在 6-64 个字符之间');
        return;
    }
    if (newPassword !== confirm) {
        showError('两次输入的新密码不一致');
        return;
    }
    if (newPassword === oldPassword) {
        showError('新密码不能和当前密码相同');
        return;
    }
    submit.disabled = true;
    submit.textContent = '保存中…';
    try {
        const res = await fetch('/api/password', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
            showError(data.error || '修改失败，请稍后重试');
            submit.disabled = false;
            submit.textContent = '保存新密码';
            return;
        }
        successBox.textContent = '密码已修改，其他设备需要重新登录';
        successBox.classList.add('show');
        form.reset();
        submit.disabled = false;
        submit.textContent = '保存新密码';
        setTimeout(() => { location.href = '/'; }, 1200);
    } catch (err) {
        showError('网络异常，请稍后重试');
        submit.disabled = false;
        submit.textContent = '保存新密码';
    }
});
