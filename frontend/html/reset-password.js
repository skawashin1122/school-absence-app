document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('reset-password-form');
    const messageEl = document.getElementById('message');

    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');

    if (!token) {
        messageEl.textContent = '無効なリンクです。';
        messageEl.classList.add('error');
        form.style.display = 'none';
        return;
    }

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        messageEl.textContent = '';
        messageEl.className = 'message';
        const newPassword = document.getElementById('new-password').value;

        try {
            const response = await fetch('/api/auth/reset-password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    reset_token: token,
                    new_password: newPassword
                })
            });

            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.detail || 'パスワードのリセットに失敗しました。');
            }

            messageEl.textContent = 'パスワードが正常にリセットされました。ログインページに移動します。';
            messageEl.classList.add('success');
            form.querySelector('button').disabled = true;

            setTimeout(() => {
                // APIから返ってきた role 情報でリダイレクト先を決定
                if (data.role === 'teacher') {
                    window.location.href = '/teacher.html';
                } else {
                    window.location.href = '/index.html';
                }
            }, 3000); // 3秒後に実行

        } catch (error) {
            messageEl.textContent = error.message;
            messageEl.classList.add('error');
        }
    });
});