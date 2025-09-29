$(document).ready(function () {

    const API_BASE_URL = '/api';
    const WEBSOCKET_URL = 'wss://localhost/ws';

    // --- DOM要素 ---
    const loginContainer = $('#login-container');
    const dashboardContainer = $('#dashboard-container');
    const loadingOverlay = $('#loading-overlay');
    const loginForm = $('#login-form');
    const loginError = $('#login-error');
    const reportsTableElement = $('#reports-table');
    const reportModal = $('#report-modal');
    const modalDetailsContent = $('#modal-details-content');
    const trendsChartCanvas = $('#trends-chart');

    // --- 状態管理 ---
    let state = {
        token: null,
        user: null,
        dataTable: null,
        trendsChart: null,
        webSocket: null,
    };

    // --- アプリケーションのメイン処理フロー ---
    async function main() {
        initializeDataTable();
        initializeTrendsChart();
        setupEventListeners();

        const token = localStorage.getItem('teacherAuthToken');
        if (token) {
            state.token = token;
            try {
                await setupDashboard();
            } catch (error) {
                console.error("ダッシュボードのセットアップに失敗 (トークン無効の可能性):", error);
                logout();
            }
        } else {
            showLoginScreen();
        }
    }

    // --- 画面表示制御 ---
    function showLoginScreen() {
        loginContainer.show();
        dashboardContainer.addClass('hidden');
    }

    function showDashboardScreen() {
        loginContainer.hide();
        dashboardContainer.removeClass('hidden');
    }

    // --- 汎用関数 ---
    const showLoading = (isLoading) => loadingOverlay.toggleClass('hidden', !isLoading);

    const apiFetch = (endpoint, options = {}) => {
        showLoading(true);
        const headers = { ...options.headers };
        if (state.token) { headers['Authorization'] = `Bearer ${state.token}`; }
        let body = options.body;
        if (!headers['Content-Type'] && body) { headers['Content-Type'] = 'application/json'; }
        if (headers['Content-Type'] === 'application/json' && body) { body = JSON.stringify(body); }
        else if (headers['Content-Type'] === 'application/x-www-form-urlencoded') { delete headers['Content-Type']; }

        return fetch(`${API_BASE_URL}${endpoint}`, { method: options.method || 'GET', headers, body })
            .then(res => {
                if (res.status === 401) {
                    console.error("認証エラー (401)。ログアウトします。");
                    logout();
                    return Promise.reject(new Error("認証トークンが無効です。"));
                }
                if (!res.ok) { return res.json().then(err => { throw new Error(err.detail || `APIエラー: ${res.statusText}`) }); }
                return res.status === 204 ? null : res.json();
            })
            .finally(() => showLoading(false));
    };

    // --- ダッシュボードのセットアップ ---
    async function setupDashboard() {
        state.user = {
            id: 1, name: '鈴木先生', email: 'teacher@example.com',
            classes: [{ id: 1, name: "1年1組" }, { id: 2, name: "1年2組" }]
        };
        $('#teacher-name').text(state.user.name);
        const classFilter = $('#class-filter');
        classFilter.html('<option value="">すべての担当クラス</option>');
        state.user.classes.forEach(cls => { classFilter.append(`<option value="${cls.id}">${cls.name}</option>`); });

        showDashboardScreen();
        await fetchReports();
        setupWebSocket();
    }

    // --- 認証 ---
    function handleLogin(event) {
        event.preventDefault();
        loginError.text('');
        const email = $('#teacher-email').val();
        const password = $('#teacher-password').val();
        const formData = new URLSearchParams();
        formData.append('username', email);
        formData.append('password', password);

        apiFetch('/auth/token', {
            method: 'POST',
            body: formData,
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        })
            .then(data => {
                state.token = data.access_token;
                localStorage.setItem('teacherAuthToken', data.access_token);
                if (data.user_info && data.user_info.is_admin) {
                    window.location.href = '/admin.html';
                } else {
                    setupDashboard();
                }
            })
            .catch(err => {
                loginError.text('メールアドレスまたはパスワードが違います。');
                console.error('Login failed:', err);
            });
    }

    const logout = () => {
        localStorage.removeItem('teacherAuthToken');
        state.token = null; state.user = null;
        if (state.dataTable) { state.dataTable.clear().draw(); }
        showLoginScreen();
    };

    // --- データテーブルとチャートの初期化 ---
    function initializeDataTable() {
        if (!state.dataTable) { state.dataTable = reportsTableElement.DataTable({ language: { url: "//cdn.datatables.net/plug-ins/1.13.6/i18n/ja.json" }, responsive: true, columns: [{ data: 'reported_at', render: data => new Date(data).toLocaleString('ja-JP', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) }, { data: 'student.name' }, { data: 'absence_date' }, { data: 'absence_type', render: data => data === 'absence' ? '欠席' : '遅刻' }, { data: 'reason_category', render: data => ({ sick: '病気', family_matter: '家庭の事情', other: 'その他' }[data] || '不明') }, { data: 'status', render: data => { const statusMap = { pending: { text: '確認中', class: 'status-pending' }, approved: { text: '承認済', class: 'status-approved' }, rejected: { text: '却下', class: 'status-rejected' }, }; const info = statusMap[data] || { text: '不明', class: '' }; return `<span class="status-badge ${info.class}">${info.text}</span>`; } }, { data: 'id', orderable: false, render: (data, type, row) => { if (row.status === 'pending') { return `<div class="action-buttons"><button class="btn-approve" data-id="${data}">承認</button></div>`; } return '処理済'; } }] }); }
    }

    function initializeTrendsChart() {
        if (!state.trendsChart) { const ctx = trendsChartCanvas[0].getContext('2d'); state.trendsChart = new Chart(ctx, { type: 'bar', data: { labels: [], datasets: [{ label: '連絡件数', data: [], backgroundColor: 'rgba(52, 152, 219, 0.7)', borderColor: 'rgba(52, 152, 219, 1)', borderWidth: 1 }] }, options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } } } }); }
    }

    // --- データ取得と表示更新 ---
    const fetchReports = async () => {
        const params = new URLSearchParams();
        if ($('#class-filter').val()) params.append('class_id', $('#class-filter').val());
        if ($('#date-start-filter').val()) params.append('start_date', $('#date-start-filter').val());
        if ($('#date-end-filter').val()) params.append('end_date', $('#date-end-filter').val());
        if ($('#reason-filter').val()) params.append('reason_category', $('#reason-filter').val());
        if ($('#status-filter').val()) params.append('status', $('#status-filter').val());
        const endpoint = `/reports?${params.toString()}`;
        try { const data = await apiFetch(endpoint); if (data) { updateDashboard(data); } } 
        catch (err) { console.error("Failed to fetch reports:", err); if (localStorage.getItem('teacherAuthToken')) { alert("データの取得に失敗しました。"); } }
    };

    // // --- データテーブルの初期化 ---
    // function initializeDataTable() {
    //     if (!state.dataTable) {
    //         state.dataTable = reportsTableElement.DataTable({
    //             language: { url: "//cdn.datatables.net/plug-ins/1.13.6/i18n/ja.json" },
    //             responsive: true,
    //             columns: [
    //                 { data: 'reported_at', render: data => new Date(data).toLocaleString('ja-JP', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) },
    //                 { data: 'student.name' },
    //                 { data: 'absence_date' },
    //                 { data: 'absence_type', render: data => data === 'absence' ? '欠席' : '遅刻' },
    //                 { data: 'reason_category', render: data => ({ sick: '病気', family_matter: '家庭の事情', other: 'その他' }[data] || '不明') },
    //                 {
    //                     data: 'status', render: data => {
    //                         const statusMap = {
    //                             pending: { text: '確認中', class: 'status-pending' },
    //                             approved: { text: '承認済', class: 'status-approved' },
    //                             rejected: { text: '却下', class: 'status-rejected' },
    //                         };
    //                         const info = statusMap[data] || { text: '不明', class: '' };
    //                         return `<span class="status-badge ${info.class}">${info.text}</span>`;
    //                     }
    //                 },
    //                 {
    //                     data: 'id', orderable: false, render: (data, type, row) => {
    //                         if (row.status === 'pending') {
    //                             return `<div class="action-buttons"><button class="btn-approve" data-id="${data}">承認</button></div>`;
    //                         }
    //                         return '処理済';
    //                     }
    //                 }
    //             ]
    //         });
    //     }
    // }

    // // ... (initializeDataTable の近くに追加)
    // function initializeTrendsChart() {
    //     if (!state.trendsChart) {
    //         const ctx = trendsChartCanvas[0].getContext('2d');
    //         state.trendsChart = new Chart(ctx, {
    //             type: 'bar', // 棒グラフ
    //             data: {
    //                 labels: [], // ラベルは後から動的に設定
    //                 datasets: [{
    //                     label: '連絡件数',
    //                     data: [], // データも後から動的に設定
    //                     backgroundColor: 'rgba(52, 152, 219, 0.7)',
    //                     borderColor: 'rgba(52, 152, 219, 1)',
    //                     borderWidth: 1
    //                 }]
    //             },
    //             options: {
    //                 responsive: true,
    //                 maintainAspectRatio: false,
    //                 scales: {
    //                     y: {
    //                         beginAtZero: true,
    //                         ticks: {
    //                             // y軸の目盛りを整数にする
    //                             stepSize: 1
    //                         }
    //                     }
    //                 }
    //             }
    //         });
    //     }
    // }

    // --- データ取得と表示更新 ---
    // fetchReports 関数を、この新しいバージョンで完全に置き換えてください。
    // const fetchReports = () => {
    //     // フィルタの値を取得
    //     const classId = $('#class-filter').val();
    //     const startDate = $('#date-start-filter').val();
    //     const endDate = $('#date-end-filter').val();
    //     const reason = $('#reason-filter').val();
    //     const status = $('#status-filter').val();

    //     // クエリパラメータを構築
    //     const params = new URLSearchParams();
    //     if (classId) params.append('class_id', classId);
    //     if (startDate) params.append('start_date', startDate);
    //     if (endDate) params.append('end_date', endDate);
    //     if (reason) params.append('reason_category', reason); // FastAPI側のパラメータ名に合わせる
    //     if (status) params.append('status', status);

    //     const queryString = params.toString();
    //     const endpoint = `/reports?${queryString}`;

    //     console.log(`データを取得します: ${endpoint}`);

    //     return apiFetch(endpoint)
    //         .then(data => {
    //             if (data) {
    //                 updateDashboard(data);
    //             }
    //         })
    //         .catch(err => {
    //             console.error("Failed to fetch reports:", err);
    //             if (localStorage.getItem('teacherAuthToken')) {
    //                 alert("データの取得に失敗しました。");
    //             }
    //         });
    // };

    const updateDashboard = (data) => {
        if (state.dataTable) { state.dataTable.clear().rows.add(data).draw(); }
        updateStats(data);
        updateTrendsChart(data); // トレンドグラフも更新
    };

    // `updateStats` 関数を新たに追加
    const updateStats = (data) => {
        // --- 日付関連のヘルパー ---
        const today = new Date();
        // タイムゾーンを考慮したYYYY-MM-DD形式の文字列を生成
        const todayStr = today.getFullYear() + '-' +
            ('0' + (today.getMonth() + 1)).slice(-2) + '-' +
            ('0' + today.getDate()).slice(-2);

        // 週の始まり（月曜日）を計算 (この部分はDateオブジェクトのままが扱いやすい)
        const startOfWeek = new Date(today);
        startOfWeek.setHours(0, 0, 0, 0);
        const dayOfWeek = today.getDay();
        const diff = today.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
        startOfWeek.setDate(diff);

        // --- 統計情報の計算 ---
        const unconfirmedCount = data.filter(r => r.status === 'pending').length;

        // ▼▼▼ 日付の比較を文字列で行うように変更 ▼▼▼
        const todayReports = data.filter(r => r.absence_date === todayStr);
        const todayTotal = todayReports.length;
        const todayAbsence = todayReports.filter(r => r.absence_type === 'absence').length;
        const todayLate = todayReports.filter(r => r.absence_type === 'late').length;

        const thisWeekTotal = data.filter(r => new Date(r.absence_date) >= startOfWeek).length;

        // --- DOM要素への反映 ---
        $('#stat-unconfirmed-count').text(unconfirmedCount);
        $('#stat-today-total').text(todayTotal);
        $('#stat-today-absence').text(todayAbsence);
        $('#stat-today-late').text(todayLate);
        $('#stat-this-week-total').text(thisWeekTotal);
    };

    const updateTrendsChart = (data) => {
        // (ここにグラフデータ加工ロジックが入る - 次のステップで実装)
    };

    // displayReportDetails` 関数を新たに追加
    const displayReportDetails = (data) => {
        // データ整形
        const typeText = data.absence_type === 'absence' ? '欠席' : '遅刻';
        const reasonText = { sick: '病気', family_matter: '家庭の事情', other: 'その他' }[data.reason_category] || '不明';
        const statusMap = { pending: '確認中', approved: '承認済', rejected: '却下' };
        const statusText = statusMap[data.status] || '不明';

        const html = `
            <p><strong>生徒名:</strong> ${data.student.name || 'N/A'}</p>
            <p><strong>対象日:</strong> ${data.absence_date || 'N/A'}</p>
            <p><strong>種別:</strong> ${typeText}</p>
            <p><strong>理由カテゴリ:</strong> ${reasonText}</p>
            <p><strong>詳細:</strong> ${data.reason_detail || 'なし'}</p>
            <hr>
            <p><strong>連絡者:</strong> 連絡者 (ID: ${data.reported_by_parent_id})</p>
            <p><strong>連絡日時:</strong> ${new Date(data.reported_at).toLocaleString('ja-JP')}</p>
            <p><strong>ステータス:</strong> ${statusText}</p>
        `;
        modalDetailsContent.html(html);
        reportModal.removeClass('hidden');
    };

    // --- WebSocket ---
    const setupWebSocket = () => {
        // 既存の接続があれば閉じる
        if (state.webSocket && state.webSocket.readyState === WebSocket.OPEN) {
            state.webSocket.close();
        }

        // client_idはユニークであれば何でも良い（例：ユーザーIDやランダムな文字列）
        const clientId = state.user?.id || Date.now();
        state.webSocket = new WebSocket(`${WEBSOCKET_URL}/${clientId}`);

        state.webSocket.onopen = () => {
            console.log("WebSocket接続が確立しました。");
        };

        state.webSocket.onmessage = (event) => {
            try {
                const newReport = JSON.parse(event.data);
                console.log("新しい連絡をWebSocketで受信:", newReport);

                // DataTablesに新しい行を追加
                if (state.dataTable) {
                    // state.dataTable.row.add(newReport).draw();
                    // テーブルの先頭に新しい行を追加して再描画
                    state.dataTable.row.add(newReport).draw(false);
                }

                // 現在表示されている全てのデータを取得し、新しいデータを加えて統計を再計算
                const allData = state.dataTable.rows().data().toArray();
                updateStats(allData);

                // チャートを更新 (データ全体を再取得するのが簡単)
                // updateChart(state.dataTable.rows().data().toArray());

                // 通知を表示
                showNotification(`新規連絡: ${newReport.student.name}さんから連絡がありました。`);

            } catch (error) {
                console.error("WebSocketメッセージの処理中にエラー:", error);
            }
        };

        state.webSocket.onclose = () => {
            console.log("WebSocket接続が切断されました。10秒後に再接続を試みます。");
            setTimeout(setupWebSocket, 10000);
        };

        state.webSocket.onerror = (error) => {
            console.error("WebSocketエラー:", error);
        };
    };

    // showNotification 関数を alert からもう少しリッチなものに変更
    const showNotification = (message) => {
        const toast = $('#notification-toast');
        toast.text(message).removeClass('hidden');
        setTimeout(() => toast.addClass('hidden'), 5000);
    };

    // --- イベントリスナー ---
    loginForm.on('submit', handleLogin);
    $('#logout-button').on('click', logout);
    $('#filter-apply-button').on('click', fetchReports);
    $('#export-csv-button').on('click', function () {
        const classId = $('#class-filter').val();
        const startDate = $('#date-start-filter').val();
        const endDate = $('#date-end-filter').val();
        const status = $('#status-filter').val();

        const params = new URLSearchParams();
        if (classId) params.append('class_id', classId);
        if (startDate) params.append('start_date', startDate);
        if (endDate) params.append('end_date', endDate);
        if (status) params.append('status', status);

        const exportUrl = `${API_BASE_URL}/reports/export?${params.toString()}`;

        // トークンをヘッダーに付けてfetchし、blobとしてダウンロード
        showLoading(true);
        fetch(exportUrl, {
            headers: { 'Authorization': `Bearer ${state.token}` }
        })
            .then(res => {
                if (!res.ok) throw new Error('CSVのダウンロードに失敗しました。');
                return res.blob();
            })
            .then(blob => {
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `reports_${new Date().toISOString().slice(0, 10)}.csv`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                window.URL.revokeObjectURL(url);
            })
            .catch(err => {
                console.error(err);
                alert(err.message);
            })
            .finally(() => showLoading(false));
    });

    reportsTableElement.on('click', '.btn-approve', function (e) {
        e.stopPropagation(); // ★行クリックイベントが発火しないようにする
        const reportId = $(this).data('id');
        const row = state.dataTable.row($(this).parents('tr'));
        apiFetch(`/reports/${reportId}/confirm`, {
            method: 'PUT',
            body: { status: 'approved' },
        })
            .then(updatedReport => {
                //  row.data(updatedReport).draw();
                row.data(updatedReport).draw(false); // 更新された行を再描画
                // ▼▼▼ この行を追加 ▼▼▼
                updateStats(state.dataTable.rows().data().toArray());
                showNotification(`ID:${reportId}の連絡を承認しました。`);
            })
            .catch(err => alert(`承認処理に失敗しました: ${err.message}`));
    });

    // テーブルの行をクリックしたらモーダルを表示
    $('#reports-table tbody').on('click', 'tr', function () {
        const rowData = state.dataTable.row(this).data();
        if (rowData) {
            displayReportDetails(rowData);
        }
    });

    // 閉じるボタンかモーダルの背景をクリックしたらモーダルを閉じる
    reportModal.on('click', function (event) {
        if ($(event.target).is('.modal-overlay, .modal-close-button')) {
            reportModal.addClass('hidden');
        }
    });

    // 既存のイベントリスナーの下に、このブロックを新たに追加します。
    $('#export-csv-button').on('click', function () {
        // 現在のフィルタ条件をすべて取得
        const classId = $('#class-filter').val();
        const startDate = $('#date-start-filter').val();
        const endDate = $('#date-end-filter').val();
        const reason = $('#reason-filter').val();
        const status = $('#status-filter').val();

        const params = new URLSearchParams();
        if (classId) params.append('class_id', classId);
        if (startDate) params.append('start_date', startDate);
        if (endDate) params.append('end_date', endDate);
        if (reason) params.append('reason_category', reason);
        if (status) params.append('status', status);

        const exportUrl = `${API_BASE_URL}/reports/export?${params.toString()}`;

        console.log(`CSVをエクスポートします: ${exportUrl}`);

        showLoading(true);
        fetch(exportUrl, {
            headers: { 'Authorization': `Bearer ${state.token}` }
        })
            .then(res => {
                if (!res.ok) {
                    // エラーレスポンスをJSONとして読み込もうと試みる
                    return res.json().then(err => { throw new Error(err.detail || 'CSVのダウンロードに失敗しました。') });
                }
                // レスポンスヘッダーからファイル名を取得する試み (より堅牢な方法)
                const disposition = res.headers.get('Content-Disposition');
                let filename = `reports_${new Date().toISOString().slice(0, 10)}.csv`;
                if (disposition && disposition.indexOf('attachment') !== -1) {
                    const filenameRegex = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/;
                    const matches = filenameRegex.exec(disposition);
                    if (matches != null && matches[1]) {
                        filename = matches[1].replace(/['"]/g, '');
                    }
                }
                return res.blob().then(blob => ({ blob, filename }));
            })
            .then(({ blob, filename }) => {
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.style.display = 'none';
                a.href = url;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                window.URL.revokeObjectURL(url);
                a.remove();
            })
            .catch(err => {
                console.error("CSV Export failed:", err);
                alert(err.message);
            })
            .finally(() => showLoading(false));
    });

    // 既存のイベントリスナーの下に、このブロックを新たに追加します。
    $('#filter-reset-button').on('click', function () {
        // フォームの入力値をリセット
        $('#class-filter').val('');
        $('#date-start-filter').val('');
        $('#date-end-filter').val('');
        $('#reason-filter').val('');
        $('#status-filter').val('');

        // リセットした状態でデータを再取得
        fetchReports();
    });

    // --- アプリケーション開始 ---
    main();
});