const API_BASE_URL = 'https://localhost/api'; // Nginx経由のフルパス

document.addEventListener('DOMContentLoaded', () => {

    // const API_BASE_URL = 'http://localhost:8000/api';
    // --- DOM要素の取得 ---
    const screens = {
        login: document.getElementById('login-screen'),
        main: document.getElementById('main-screen'),
        confirm: document.getElementById('confirm-screen'),
        complete: document.getElementById('complete-screen'),
    };
    const mainContents = {
        report: document.getElementById('report-content'),
        history: document.getElementById('history-content'),
    };
    const loginForm = document.getElementById('login-form');
    const reportForm = document.getElementById('report-form');
    const studentSelect = document.getElementById('student-select');
    const absenceDate = document.getElementById('absence-date');
    const loginError = document.getElementById('login-error');
    const reportError = document.getElementById('report-error');
    const confirmDetails = document.getElementById('confirm-details');
    const historyList = document.getElementById('history-list');
    const loadingOverlay = document.getElementById('loading-overlay');
    const logoutButton = document.getElementById('logout-button');


    // --- 状態管理 ---
    let state = {
        token: null,
        user: null, // {id, name, email, children: [{id, name}]}
        reportData: null,
    };

    // --- 画面表示制御 ---
    const showScreen = (screenName) => {
        Object.values(screens).forEach(screen => screen.classList.add('hidden'));
        if (screens[screenName]) {
            screens[screenName].classList.remove('hidden');
        }
    };
    const showMainContent = (contentName) => {
        Object.values(mainContents).forEach(content => content.classList.add('hidden'));
        if (mainContents[contentName]) {
            mainContents[contentName].classList.remove('hidden');
        }
        document.querySelectorAll('.tab-button').forEach(btn => btn.classList.remove('active'));
        document.getElementById(`tab-${contentName}`).classList.add('active');
    };
    const showLoading = (isLoading) => {
        loadingOverlay.classList.toggle('hidden', !isLoading);
    };

    // --- API通信 ---
    const apiFetch = async (endpoint, options = {}) => {
        showLoading(true);
        try {
            const defaultHeaders = {
                'Content-Type': 'application/json',
            };

            if (state.token) {
                defaultHeaders['Authorization'] = `Bearer ${state.token}`;
            }
            const res = await fetch(`${API_BASE_URL}${endpoint}`, {
                ...options,
                headers: {
                    ...defaultHeaders,
                    ...options.headers,
                },
            });
            if (!res.ok) {
                const errorData = await res.json().catch(() => ({ detail: 'An unknown error occurred.' }));
                throw new Error(errorData.detail || `HTTP error! status: ${res.status}`);
            }
            return res.status === 204 ? null : await res.json();
        } finally {
            showLoading(false);
        }
    };
    
    // --- 認証関連 ---
    const handleLogin = async (event) => {
        event.preventDefault();
        loginError.textContent = '';
        const email = document.getElementById('email').value; // loginForm変数がないため直接取得
        const password = document.getElementById('password').value;
        const formData = new URLSearchParams();
        formData.append('username', email);
        formData.append('password', password);

        try {
            const data = await apiFetch('/auth/token', {
                method: 'POST',
                body: formData,
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            });
            
            // 1. トークンを保存
            state.token = data.access_token;
            localStorage.setItem('authToken', state.token);
            
            // 2. ユーザー情報全体（子供の情報を含む）をJSON文字列として保存
            localStorage.setItem('userInfo', JSON.stringify(data.user_info));
            
            // 3. 画面初期化
            initializeUser(data.user_info);

        } catch (error) {
            loginError.textContent = "メールアドレスまたはパスワードが違います。";
            console.error('Login failed:', error);
        }
    };

    // logout 関数を修正 (名前なども非表示にする)
    const logout = () => {
        state.token = null;
        state.user = null;
        localStorage.removeItem('authToken');
        localStorage.removeItem('userInfo');

        // ▼▼▼ この3行が重要 ▼▼▼
        const parentNameEl = document.getElementById('parent-name');
        const changePasswordLink = document.getElementById('change-password-link');
        const logoutButton = document.getElementById('logout-button');
        
        if(parentNameEl) parentNameEl.classList.add('hidden');
        if(changePasswordLink) changePasswordLink.classList.add('hidden');
        if(logoutButton) logoutButton.classList.add('hidden');

        showScreen('login');
    };
    
    // --- 初期化・ユーザー情報設定 ---
    const initializeUser = (userInfo) => {

        // APIから受け取った本物のユーザー情報をstateに保存
        state.user = userInfo;

        // ▼▼▼ このブロックを新たに追加 ▼▼▼
        if (state.user && state.user.name) {

            // ヘッダーに保護者名を表示
            const parentNameEl = document.getElementById('parent-name');
            const changePasswordLink = document.getElementById('change-password-link');
            const logoutButton = document.getElementById('logout-button');

            // パスワード変更とログアウトボタンを表示
            if(parentNameEl) {
                parentNameEl.textContent = `${state.user.name} 様`;
                parentNameEl.classList.remove('hidden');
            }
            if(changePasswordLink) changePasswordLink.classList.remove('hidden');
            if(logoutButton) logoutButton.classList.remove('hidden');

        } else {
            // ▼▼▼ デバッグログを追加 ▼▼▼
            console.error("【エラー】state.user または state.user.name が見つからないため、ヘッダーを更新できません。");
        }
        // ▲▲▲ ここまで追加 ▲▲▲
        
        setupMainScreen();
        showScreen('main');
    };

    const setupMainScreen = () => {
        // 生徒選択プルダウンの作成
        studentSelect.innerHTML = '';
        if (state.user && state.user.children && state.user.children.length > 0) {
            if (state.user.children.length === 1) {
                const child = state.user.children[0];
                studentSelect.innerHTML = `<option value="${child.id}" selected>${child.name}</option>`;
                // disabled = true をやめて、CSSクラスを付与する
                studentSelect.classList.add('readonly-select'); // 'readonly-select' というクラスを追加
            } else {
                // ▼▼▼ 子供が複数人の場合の処理 ▼▼▼
                studentSelect.innerHTML = '<option value="" disabled selected>生徒を選択してください</option>';
                state.user.children.forEach(child => {
                    const option = document.createElement('option');
                    option.value = child.id;
                    option.textContent = child.name;
                    studentSelect.appendChild(option);
                    // 他のケースでは、このクラスがもし残っていたら削除する
                    studentSelect.classList.remove('readonly-select');
                });
                // プルダウンを有効化
                studentSelect.disabled = false;
            }
        } else {
            // ▼▼▼ 子供が登録されていない場合の処理 ▼▼▼
            studentSelect.innerHTML = '<option value="" disabled selected>登録されているお子さんがいません</option>';
            studentSelect.disabled = true;
        }
                
        // 日付の初期設定（当日〜7日後まで選択可能）
        const today = new Date();
        const maxDate = new Date();
        maxDate.setDate(today.getDate() + 7);
        const formatDate = (d) => d.toISOString().split('T')[0];
        
        absenceDate.value = formatDate(today);
        absenceDate.min = formatDate(today);
        absenceDate.max = formatDate(maxDate);

        showMainContent('report');
    };

    // --- 報告フォーム関連 ---
    const handleReportFormSubmit = (event) => {
        event.preventDefault();
        reportError.textContent = '';

        const formData = new FormData(reportForm);
        
        // 各値を変数に格納する
        const studentId = parseInt(formData.get('student-select'));
        const absenceType = formData.get('absence-type');
        
        // ▼▼▼ ここを修正 ▼▼▼
        // absenceDate はグローバルスコープで定義済みなので、別の変数名にする
        const selectedDate = absenceDate.value; 
        
        const reasonCategory = formData.get('reason-category');
        const reasonDetail = formData.get('reason-detail');

        // より具体的なバリデーション
        if (isNaN(studentId)) {
            reportError.textContent = '生徒を選択してください。';
            return;
        }
        if (!reasonCategory) {
            reportError.textContent = '理由を選択してください。';
            return;
        }

        // バリデーション成功後にstateに保存
        state.reportData = {
            student_id: studentId,
            absence_type: absenceType,
            absence_date: selectedDate, // ← 修正した変数名を使う
            reason_category: reasonCategory,
            reason_detail: reasonDetail,
        };
        
        displayConfirmation();
        showScreen('confirm');
    };
    
    // --- 確認・送信処理 ---
    const displayConfirmation = () => {
        const studentName = state.user.children.find(c => c.id === state.reportData.student_id)?.name || 'N/A';
        const typeText = state.reportData.absence_type === 'absence' ? '欠席' : '遅刻';
        const reasonText = {
            'sick': '病気',
            'family_matter': '家庭の事情',
            'other': 'その他'
        }[state.reportData.reason_category];

        confirmDetails.innerHTML = `
            <p><strong>生徒:</strong> ${studentName}</p>
            <p><strong>種別:</strong> ${typeText}</p>
            <p><strong>日付:</strong> ${state.reportData.absence_date}</p>
            <p><strong>理由:</strong> ${reasonText}</p>
            <p><strong>詳細:</strong> ${state.reportData.reason_detail || 'なし'}</p>
        `;
    };
    
    const submitReport = async () => {
        try {
            await apiFetch('/reports', {
                method: 'POST',
                body: JSON.stringify(state.reportData),
            });
            reportForm.reset();
            setupMainScreen(); // 日付などをリセットするため
            showScreen('complete');
        } catch (error) {
            alert(`送信に失敗しました: ${error.message}`);
            showScreen('main'); // エラーが出たらフォーム画面に戻る
        }
    };
    
    // --- 履歴表示 ---
    const fetchAndDisplayHistory = async () => {
        showMainContent('history');
        historyList.innerHTML = '';
        try {
            // ▼▼▼ 呼び出すURLを '/reports/my-history' に変更 ▼▼▼
            const reports = await apiFetch('/reports/my-history');

            if (reports.length === 0) {
                historyList.innerHTML = '<p>連絡履歴はありません。</p>';
                return;
            }
            
            // 取得したデータを日付の新しい順にソート
            reports.sort((a,b) => new Date(b.reported_at) - new Date(a.reported_at));

            reports.forEach(report => {
                const item = document.createElement('div');
                item.className = 'history-item';
                item.dataset.status = report.status;
                const typeText = report.absence_type === 'absence' ? '欠席' : '遅刻';
                const statusMap = {
                    'pending': { text: '確認中', class: 'status-pending' },
                    'approved': { text: '承認済', class: 'status-approved' },
                    'rejected': { text: '却下', class: 'status-rejected' }
                };
                const statusInfo = statusMap[report.status] || { text: '不明', class: '' };
                
                item.innerHTML = `
                    <div class="history-item-header">
                        <span>${report.student.name} - ${report.absence_date}</span>
                        <span class="status-badge ${statusInfo.class}">${statusInfo.text}</span>
                    </div>
                    <div class="history-item-body">
                        <p><strong>種別:</strong> ${typeText}</p>
                        <p><strong>理由:</strong> ${report.reason_detail || '詳細なし'}</p>
                    </div>
                `;
                historyList.appendChild(item);
            });

        } catch (error) {
            historyList.innerHTML = `<p class="error-message">履歴の取得に失敗しました: ${error.message}</p>`;
            console.error("History fetch failed:", error);
        }
    };

    // --- イベントリスナーの設定 ---
    loginForm.addEventListener('submit', handleLogin);
    reportForm.addEventListener('submit', handleReportFormSubmit);
    logoutButton.addEventListener('click', logout);
    document.getElementById('submit-report-button').addEventListener('click', submitReport);
    document.getElementById('back-to-form-button').addEventListener('click', () => showScreen('main'));
    document.getElementById('back-to-top-button').addEventListener('click', () => {
        showScreen('main');
        showMainContent('report');
    });
    document.getElementById('tab-report').addEventListener('click', () => showMainContent('report'));
    document.getElementById('tab-history').addEventListener('click', fetchAndDisplayHistory);


    // --- 初期化処理 ---
    const init = () => {
        const token = localStorage.getItem('authToken');
        const userInfoJson = localStorage.getItem('userInfo'); // ★userInfoを取得

        if (token && userInfoJson) {
            state.token = token;
            
            // ★JSONをパースしてinitializeUserに渡す
            const userInfo = JSON.parse(userInfoJson);
            
            // ▼▼▼ デバッグログを追加 ▼▼▼
            console.log("【リロード時】これから initializeUser を呼び出します。userInfo:", userInfo);

            initializeUser(userInfo);
        } else {
            // トークンまたは情報がなければログアウト（ログイン画面表示）
            showScreen('login');
        }
    };

    init();

});