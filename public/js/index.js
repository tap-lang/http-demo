// 首页：检查登录状态，已登录显示用户卡片，未登录显示登录 / 注册入口。

const loading = document.getElementById('loading');
const guest = document.getElementById('guest');
const member = document.getElementById('member');

async function refresh() {
    loading.hidden = false;
    guest.hidden = true;
    member.hidden = true;
    try {
        const res = await fetch('/api/me', { credentials: 'same-origin' });
        if (!res.ok) throw new Error('not logged in');
        const data = await res.json();
        show(data.user);
    } catch (err) {
        loading.hidden = true;
        guest.hidden = false;
    }
}

function show(user) {
    loading.hidden = true;
    guest.hidden = true;
    member.hidden = false;
    document.getElementById('avatar').textContent = (user.username || '?').charAt(0).toUpperCase();
    document.getElementById('username').textContent = user.username;
    document.getElementById('role').textContent = user.role;
    document.getElementById('meta').textContent = '用户 ID：' + user.id;
}

document.getElementById('logout').addEventListener('click', async () => {
    try {
        await fetch('/api/logout', { method: 'POST', credentials: 'same-origin' });
    } catch (err) {}
    location.href = '/';
});

refresh();
