document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('change-password-form');
    const messageEl = document.getElementById('message');
    const token = localStorage.getItem('authToken') || localStorage.getItem('teacherAuthToken');

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        messageEl.textContent = '';
        messageEl.className = 'message';

        if (!token) {
            messageEl.textContent = 'ログインしていません。';
            messageEl.classList.add('error');
            return;
        }

        const currentPassword = document.getElementById('current-password').value;
        const newPassword = document.getElementById('new-password').value;

        try {
            const response = await fetch('/api/users/me/change-password', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    current_password: currentPassword,
                    new_password: newPassword
                })
            });
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.detail || 'パスワードの変更に失敗しました。');
            }

            messageEl.textContent = 'パスワードが正常に変更されました。';
            messageEl.classList.add('success');
            form.reset();

        } catch (error) {
            messageEl.textContent = error.message;
            messageEl.classList.add('error');
        }
    });
});