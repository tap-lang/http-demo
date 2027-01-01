// 首页：检查登录状态，已登录显示用户卡片（可换头像），未登录显示登录 / 注册入口。

const loading = document.getElementById('loading');
const guest = document.getElementById('guest');
const member = document.getElementById('member');
const avatarBox = document.getElementById('avatar');
const avatarPick = document.getElementById('avatar_pick');
const avatarFile = document.getElementById('avatar_file');
const avatarStatus = document.getElementById('avatar_status');

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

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

function showAvatar(user) {
    avatarBox.textContent = '';
    if (user.avatar) {
        const img = document.createElement('img');
        img.src = user.avatar;
        img.alt = '头像';
        avatarBox.appendChild(img);
    } else {
        avatarBox.textContent = (user.username || '?').charAt(0).toUpperCase();
    }
}

function show(user) {
    loading.hidden = true;
    guest.hidden = true;
    member.hidden = false;
    showAvatar(user);
    document.getElementById('username').textContent = user.username;
    document.getElementById('role').textContent = user.role;
    document.getElementById('meta').textContent = '用户 ID：' + user.id;
}

function setAvatarStatus(message, kind) {
    avatarStatus.textContent = message;
    avatarStatus.className = 'avatar-status' + (kind ? ' ' + kind : '');
}

// 选图 → 前端先挡明显不合规的（类型 / 大小），再 multipart 传到 POST /api/avatar。
// Content-Type 不手写，让浏览器带上 boundary。
async function uploadAvatar(file) {
    if (AVATAR_TYPES.indexOf(file.type) < 0) {
        setAvatarStatus('只支持 PNG / JPEG / GIF / WebP 图片', 'error-text');
        return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
        setAvatarStatus('图片不能超过 2 MB', 'error-text');
        return;
    }
    const form = new FormData();
    form.append('avatar', file);
    avatarPick.disabled = true;
    avatarPick.textContent = '上传中…';
    setAvatarStatus('', '');
    try {
        const res = await fetch('/api/avatar', {
            method: 'POST',
            credentials: 'same-origin',
            body: form,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
            const message = data.error === 'not logged in'
                ? '登录已失效，请重新登录'
                : (data.error || '上传失败，请稍后重试');
            setAvatarStatus(message, 'error-text');
            return;
        }
        show(data.user);
        setAvatarStatus('头像已更新', 'ok-text');
    } catch (err) {
        setAvatarStatus('网络异常，请稍后重试', 'error-text');
    } finally {
        avatarPick.disabled = false;
        avatarPick.textContent = '更换头像';
    }
}

avatarPick.addEventListener('click', () => avatarFile.click());
avatarBox.addEventListener('click', () => avatarFile.click());
avatarFile.addEventListener('change', () => {
    const file = avatarFile.files && avatarFile.files[0];
    avatarFile.value = '';
    if (file) {
        uploadAvatar(file);
    }
});

document.getElementById('logout').addEventListener('click', async () => {
    try {
        await fetch('/api/logout', { method: 'POST', credentials: 'same-origin' });
    } catch (err) {}
    location.href = '/';
});

refresh();
