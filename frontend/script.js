document.addEventListener('DOMContentLoaded', () => {
    // FastAPIサーバーのステータスを確認
    fetch('/api/status')
        .then(response => response.json())
        .then(data => {
            const statusDiv = document.getElementById('api-status');
            if (data.status === 'ok') {
                statusDiv.textContent = 'バックエンドサーバーとの通信に成功しました。';
                statusDiv.style.color = 'green';
            } else {
                statusDiv.textContent = 'バックエンドサーバーとの通信に失敗しました。';
                statusDiv.style.color = 'red';
            }
        })
        .catch(error => {
            console.error('Error:', error);
            const statusDiv = document.getElementById('api-status');
            statusDiv.textContent = 'バックエンドサーバーに接続できません。';
            statusDiv.style.color = 'red';
        });
});