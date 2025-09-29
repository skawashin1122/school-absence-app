document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('change-password-form');
    const messageEl = document.getElementById('message');
    
    // 両方のトークンを試して、どちらが存在するかでユーザー種別を判別
    const teacherToken = localStorage.getItem('teacherAuthToken');
    const parentToken = localStorage.getItem('authToken');
    const token = teacherToken || parentToken; // どちらか存在する方のトークンを使用
    const userType = teacherToken ? 'teacher' : 'parent'; // トークンの種類を判別

    // 「戻る」ボタンのリンク先をユーザー種別に応じて動的に設定
    const backButton = form.querySelector('a.button-secondary');
    if (backButton) {
        if (userType === 'teacher') {
            // 教員の場合は teacher.html に戻るのが自然
            // (ログイン済みであればダッシュボードが表示される)
            backButton.href = '/teacher.html';
        } else {
            // 保護者の場合は index.html に戻る
            backButton.href = '/index.html';
        }
    }

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        messageEl.textContent = '';
        messageEl.className = 'message';

        if (!token) {
            messageEl.textContent = 'ログイン情報が見つかりません。再度ログインしてください。';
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

            messageEl.textContent = 'パスワードが正常に変更されました。2秒後にログイン画面に戻ります。';
            messageEl.classList.add('success');
            form.reset();
            form.querySelector('button').disabled = true;

            // 新しいパスワードで再ログインしてもらうため、古いトークンは削除
            localStorage.removeItem('teacherAuthToken');
            localStorage.removeItem('authToken');

            // 2秒後に、ユーザー種別に応じたログイン画面にリダイレクト
            setTimeout(() => {
                if (userType === 'teacher') {
                    window.location.href = '/teacher.html';
                } else {
                    window.location.href = '/index.html';
                }
            }, 2000);

        } catch (error) {
            messageEl.textContent = error.message;
            messageEl.classList.add('error');
        }
    });
});