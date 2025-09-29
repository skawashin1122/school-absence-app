$(document).ready(function() {
    const API_BASE_URL = '/api/admin';
    const token = localStorage.getItem('teacherAuthToken'); // 管理者(教員)のトークンを使う

    if (!token) {
        window.location.href = '/teacher.html'; // トークンがなければ教員ログイン画面へ
        return;
    }

    const apiFetch = (endpoint, options = {}) => {
        return fetch(`${API_BASE_URL}${endpoint}`, {
            ...options,
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}`, ...options.headers }
        }).then(res => res.ok ? res.json() : Promise.reject(res.statusText));
    };

    // データ読み込み関数
    const loadUsers = () => {
        apiFetch('/users').then(data => {
            $('#teacher-list').empty();
            data.teachers.forEach(u => $('#teacher-list').append(`<li>${u.name} (${u.email})</li>`));
            $('#parent-list').empty();
            data.parents.forEach(u => $('#parent-list').append(`<li>${u.name} (${u.email})</li>`));
        }).catch(err => console.error("ユーザー取得失敗:", err));
    };
    
    const loadStudentsAndClasses = () => {
        apiFetch('/classes').then(classes => {
            const classSelect = $('#create-student-form [name="class_id"]');
            classSelect.html('<option value="">クラスを選択</option>');
            classes.forEach(c => classSelect.append(`<option value="${c.id}">${c.grade}年 ${c.class_name}</option>`));
        });
        apiFetch('/students').then(students => {
            $('#student-list').empty();
            students.forEach(s => $('#student-list').append(`<li>${s.name}</li>`));
        });
    };

    // --- ログアウト処理 ---
    const logout = () => {
        // ローカルストレージから教員用のトークンを削除
        localStorage.removeItem('teacherAuthToken');
        // 教員用のログインページにリダイレクト
        window.location.href = '/teacher.html';
    };
    
    // フォーム送信イベント
    $('#create-user-form').on('submit', function(e) {
        e.preventDefault();
        const role = $(this.elements.role).val();
        const data = {
            name: $(this.elements.name).val(),
            email: $(this.elements.email).val(),
            password: $(this.elements.password).val()
        };
        apiFetch(`/users/${role}`, {
            method: 'POST',
            body: JSON.stringify(data)
        }).then(() => {
            alert(`${role === 'teacher' ? '教員' : '保護者'}を作成しました。`);
            this.reset();
            loadUsers();
        }).catch(err => alert("作成に失敗しました。"));
    });

    $('#create-student-form').on('submit', function(e) {
        e.preventDefault();
        const data = {
            name: $(this.elements.name).val(),
            class_id: parseInt($(this.elements.class_id).val())
        };
        apiFetch('/students', {
            method: 'POST',
            body: JSON.stringify(data)
        }).then(() => {
            alert('生徒を登録しました。');
            this.reset();
            loadStudentsAndClasses();
        }).catch(err => alert("登録に失敗しました。"));
    });

    // ログアウトボタンにクリックイベントを追加
    $('#logout-button').on('click', logout);

    // 初期データ読み込み
    loadUsers();
    loadStudentsAndClasses();
});