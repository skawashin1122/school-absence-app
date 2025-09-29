document.addEventListener('DOMContentLoaded', () => {
    const API_BASE_URL = '/api'; // ★ APIのベースURLを定義

    // --- 「戻る」ボタンのリンク先を動的に設定 ---
    const backButton = document.querySelector('a.button-secondary');
    if (backButton) {
        const params = new URLSearchParams(window.location.search);
        const fromPage = params.get('from'); // URLから 'from' パラメータを取得

        if (fromPage === 'teacher') {
            backButton.href = '/teacher.html';
        } else {
            // デフォルトは保護者画面
            backButton.href = '/index.html';
        }
    }

    const form = document.getElementById('forgot-password-form');
    const messageEl = document.getElementById('message');

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        messageEl.textContent = '';
        messageEl.className = 'message';
        const email = document.getElementById('email').value;

        try {
            // ★ APIのベースURLを使うように修正
            const response = await fetch(`${API_BASE_URL}/auth/password-recovery`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: email })
            });

            // ▼▼▼ JSONパースエラーを防ぐための堅牢なエラーハンドリング ▼▼▼
            if (!response.ok) {
                // エラーレスポンスがJSON形式とは限らないので、まずテキストとして取得
                const errorText = await response.text();
                try {
                    // JSONとしてパースを試みる
                    const errorJson = JSON.parse(errorText);
                    throw new Error(errorJson.detail || 'リクエストに失敗しました。');
                } catch (jsonError) {
                    // JSONでなければ、そのままテキストをエラーメッセージとする
                    console.error("サーバーからの非JSONエラーレスポンス:", errorText);
                    throw new Error('サーバーから予期しない応答がありました。');
                }
            }
            
            const data = await response.json();
            // ▲▲▲ ここまで ▲▲▲
            
            messageEl.textContent = 'パスワードリセットの案内を送信しました。メールをご確認ください。（実際にはバックエンドのコンソールを確認）';
            messageEl.classList.add('success');
            form.querySelector('button').disabled = true;

        } catch (error) {
            messageEl.textContent = error.message;
            messageEl.classList.add('error');
        }
    });
});