$(document).ready(function() {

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
        if (state.token) {
            headers['Authorization'] = `Bearer ${state.token}`;
        }
        let body = options.body;
        if (!headers['Content-Type'] && body) {
            headers['Content-Type'] = 'application/json';
        }
        if (headers['Content-Type'] === 'application/json' && body) {
            body = JSON.stringify(body);
        } else if (headers['Content-Type'] === 'application/x-www-form-urlencoded') {
            delete headers['Content-Type'];
        }

        return fetch(`${API_BASE_URL}${endpoint}`, {
            method: options.method || 'GET',
            headers,
            body
        })
        .then(res => {
            if (res.status === 401) {
                console.error("認証エラー (401)。ログアウトします。");
                logout();
                return Promise.reject(new Error("認証トークンが無効です。"));
            }
            if (!res.ok) {
                return res.json().then(err => {
                    throw new Error(err.detail || `APIエラー: ${res.statusText}`);
                });
            }
            return res.status === 204 ? null : res.json();
        })
        .finally(() => showLoading(false));
    };

    // --- ダッシュボードのセットアップ ---
    async function setupDashboard() {
        // ユーザー情報部分をAPI呼び出しに置き換える ▼▼▼
        try {
            // 1. ログインユーザー自身の情報を取得
            const userInfo = await apiFetch('/users/me'); // 新しいAPIエンドポイント
            state.user = userInfo;
            $('#teacher-name').text(state.user.name); // APIから取得した本物の名前を表示

            // 2. クラスリストを取得
            const classes = await apiFetch('/classes'); // 新しい一般教員向けAPIを呼び出し

            // 3. クラスフィルタを生成
            const classFilter = $('#class-filter');
            classFilter.html('<option value="">全クラス</option>');

            // console.log("クラスリスト:", JSON.parse(JSON.stringify(classes))); // (1) 状態をログに出力

            // 学年ごとのグループ分けは不要になるので、シンプルなループに変更
            classes.forEach(c => {
                // オプションのテキストを「X年 Y科」の形式にする
                const optionText = `${c.grade}年 ${c.class_name}`;
                classFilter.append(`<option value="${c.id}">${optionText}</option>`);
            });
            // // (学年ごとのグループ分けロジックは変更なし)
            // const classesByGrade = {};
            // classes.forEach(c => {
            //     if (!classesByGrade[c.grade]) classesByGrade[c.grade] = [];
            //     classesByGrade[c.grade].push(c);
            // });
            // for (const grade in classesByGrade) {
            //     const group = $(`<optgroup label="${grade}年生"></optgroup>`);
            //     classesByGrade[grade].forEach(c => {
            //         group.append(`<option value="${c.id}">${c.class_name}</option>`);
            //     });
            //     classFilter.append(group);
            // }
        } catch (error) {
            console.error("ダッシュボードの初期情報の取得に失敗しました:", error);
            alert("ダッシュボード情報の取得に失敗しました。");
            throw error; // エラーを re-throw して main 関数の catch でログアウトさせる
        }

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
        state.token = null;
        state.user = null;
        if (state.webSocket) {
            state.webSocket.close();
        }
        if (state.dataTable) {
            state.dataTable.clear().draw();
        }
        showLoginScreen();
    };

    // --- データテーブルとチャートの初期化 ---
    function initializeDataTable() {
        if (!state.dataTable) {
            state.dataTable = reportsTableElement.DataTable({
                language: { url: "//cdn.datatables.net/plug-ins/1.13.6/i18n/ja.json" },
                responsive: true,
                order: [[0, 'desc']],
                columns: [
                    { data: 'reported_at', render: data => new Date(data).toLocaleString('ja-JP', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) },
                    { data: 'student.name' },
                    { data: 'student.class_.grade', defaultContent: '未' }, // データがなければ "未" と表示
                    { data: 'student.class_.class_name', defaultContent: '所属' },
                    { data: 'absence_date' },
                    { data: 'absence_type', render: data => data === 'absence' ? '欠席' : '遅刻' },
                    { data: 'reason_category', render: data => ({ sick: '病気', family_matter: '家庭の事情', other: 'その他' }[data] || '不明') },
                    {
                        data: 'status', render: data => {
                            const statusMap = {
                                pending: { text: '確認中', class: 'status-pending' },
                                approved: { text: '承認済', class: 'status-approved' },
                                rejected: { text: '却下', class: 'status-rejected' },
                            };
                            const info = statusMap[data] || { text: '不明', class: '' };
                            return `<span class="status-badge ${info.class}">${info.text}</span>`;
                        }
                    },
                    {
                        data: 'id', orderable: false, render: (data, type, row) => {
                            if (row.status === 'pending') {
                                return `<div class="action-buttons"><button class="btn-approve" data-id="${data}">承認</button></div>`;
                            }
                            return '処理済';
                        }
                    }
                ]
            });
        }
    }

    function initializeTrendsChart() {
        if (!state.trendsChart) {
            const ctx = trendsChartCanvas[0].getContext('2d');
            state.trendsChart = new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: [],
                    datasets: [{
                        label: '連絡件数',
                        data: [],
                        backgroundColor: 'rgba(52, 152, 219, 0.7)',
                        borderColor: 'rgba(52, 152, 219, 1)',
                        borderWidth: 1
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: {
                        y: {
                            beginAtZero: true,
                            ticks: {
                                stepSize: 1
                            }
                        }
                    }
                }
            });
        }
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

        try {
            const data = await apiFetch(endpoint);
            if (data) {
                updateDashboard(data);
            }
        } catch (err) {
            console.error("Failed to fetch reports:", err);
            // エラーハンドリングはapiFetchに集約されているので、ここでは再スロー
            throw err;
        }
    };

    const updateDashboard = (data) => {
        if (state.dataTable) {
            state.dataTable.clear().rows.add(data).draw();
        }
        updateStats(data);
        updateTrendsChart(data);
    };

    const updateStats = (data) => {
        const today = new Date();
        const todayStr = today.getFullYear() + '-' + ('0' + (today.getMonth() + 1)).slice(-2) + '-' + ('0' + today.getDate()).slice(-2);
        const startOfWeek = new Date(today);
        startOfWeek.setHours(0, 0, 0, 0);
        const dayOfWeek = today.getDay();
        const diff = today.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
        startOfWeek.setDate(diff);

        const unconfirmedCount = data.filter(r => r.status === 'pending').length;
        const todayReports = data.filter(r => r.absence_date === todayStr);
        const todayTotal = todayReports.length;
        const todayAbsence = todayReports.filter(r => r.absence_type === 'absence').length;
        const todayLate = todayReports.filter(r => r.absence_type === 'late').length;
        const thisWeekTotal = data.filter(r => new Date(r.absence_date) >= startOfWeek).length;

        $('#stat-unconfirmed-count').text(unconfirmedCount);
        $('#stat-today-total').text(todayTotal);
        $('#stat-today-absence').text(todayAbsence);
        $('#stat-today-late').text(todayLate);
        $('#stat-this-week-total').text(thisWeekTotal);
    };

    const updateTrendsChart = (data) => {
        if (!state.trendsChart) return;

        // --- 週別データの集計 ---
        const weeklyData = {};
        const labelsWeekly = [];
        const today = new Date();
        today.setHours(0,0,0,0);

        // 今日から過去7日分のラベルと初期データを作成
        for (let i = 6; i >= 0; i--) {
            const date = new Date(today);
            date.setDate(today.getDate() - i);
            const label = `${date.getMonth() + 1}/${date.getDate()}`; // "8/27" 形式
            labelsWeekly.push(label);
            weeklyData[label] = 0;
        }
        // 取得したデータ（フィルタ後）を日別に集計
        data.forEach(report => {
            const reportDate = new Date(report.absence_date);
            // 直近7日間のデータのみを対象
            if ((today - reportDate) / (1000 * 60 * 60 * 24) < 7) {
                const label = `${reportDate.getMonth() + 1}/${reportDate.getDate()}`;
                if (weeklyData.hasOwnProperty(label)) {
                    weeklyData[label]++;
                }
            }
        });

        // --- 月別データの集計 ---
        const monthlyData = {};
        const labelsMonthly = [];
        const currentMonth = today.getMonth();
        const currentYear = today.getFullYear();

        // 今月から過去6ヶ月分のラベルと初期データを作成
        for (let i = 5; i >= 0; i--) {
            const date = new Date(currentYear, currentMonth - i, 1);
            const label = `${date.getFullYear()}/${date.getMonth() + 1}`; // "2025/8" 形式
            labelsMonthly.push(label);
            monthlyData[label] = 0;
        }
        // 取得したデータ（フィルタ後）を月別に集計
        data.forEach(report => {
            const reportDate = new Date(report.absence_date);
            const label = `${reportDate.getFullYear()}/${reportDate.getMonth() + 1}`;
            if (monthlyData.hasOwnProperty(label)) {
                monthlyData[label]++;
            }
        });

        // --- グラフの更新 ---
        // 現在アクティブなボタンに応じて表示を切り替え
        const isWeeklyActive = $('#toggle-weekly').hasClass('active');
        
        state.trendsChart.data.labels = isWeeklyActive ? labelsWeekly : labelsMonthly;
        state.trendsChart.data.datasets[0].data = isWeeklyActive ? Object.values(weeklyData) : Object.values(monthlyData);
        
        // アニメーション付きでグラフを更新
        state.trendsChart.update();
    };

    function displayReportDetails(data) {
        const typeText = data.absence_type === 'absence' ? '欠席' : '遅刻';
        const reasonText = { sick: '病気', family_matter: '家庭の事情', other: 'その他' }[data.reason_category] || '不明';
        const statusMap = { pending: '確認中', approved: '承認済', rejected: '却下' };
        const statusText = statusMap[data.status] || '不明';
        const html = `
            <p><strong>生徒名:</strong> ${data.student.name || 'N/A'}</p>
            <p><strong>学年:</strong> ${data.student.class_ ? data.student.class_.grade + '年' : '未所属'}</p>
            <p><strong>クラス:</strong> ${data.student.class_ ? data.student.class_.class_name : ''}</p>
            <p><strong>対象日:</strong> ${data.absence_date || 'N/A'}</p>
            <p><strong>種別:</strong> ${typeText}</p>
            <p><strong>理由カテゴリ:</strong> ${reasonText}</p>
            <p><strong>詳細:</strong> ${data.reason_detail || '（記載なし）'}</p>
            <hr>
            <p><strong>連絡者名:</strong> ${data.reporter.name || 'N/A'}</p>
            <p><strong>連絡日時:</strong> ${new Date(data.reported_at).toLocaleString('ja-JP')}</p>
            <p><strong>ステータス:</strong> ${statusText}</p>
        `;
        modalDetailsContent.html(html);
        reportModal.removeClass('hidden');
    }

    // --- WebSocket ---
    const setupWebSocket = () => {
        if (state.webSocket && state.webSocket.readyState < 2) { return; }
        const clientId = state.user?.id || Date.now();
        state.webSocket = new WebSocket(`${WEBSOCKET_URL}/${clientId}`);
        state.webSocket.onopen = () => { console.log("WebSocket接続が確立しました。"); };
        state.webSocket.onmessage = (event) => {
            try {
                const newReport = JSON.parse(event.data);
                if (state.dataTable) { state.dataTable.row.add(newReport).draw(false); }
                const allData = state.dataTable.rows().data().toArray();
                updateDashboard(allData);
                showNotification(`新規連絡: ${newReport.student.name}さんから連絡がありました。`);
            } catch (error) { console.error("WebSocketメッセージの処理中にエラー:", error); }
        };
        state.webSocket.onclose = () => { console.log("WebSocket接続が切断されました。5秒後に再接続を試みます。"); setTimeout(setupWebSocket, 5000); };
        state.webSocket.onerror = (error) => { console.error("WebSocketエラー:", error); };
    };
    
    const showNotification = (message) => {
        const toast = $('#notification-toast');
        toast.text(message).removeClass('hidden');
        setTimeout(() => toast.addClass('hidden'), 5000);
    };

    // --- イベントリスナー設定 ---
    function setupEventListeners() {
        loginForm.on('submit', handleLogin);
        $('#logout-button').on('click', logout);
        $('#filter-apply-button').on('click', fetchReports);

        $('#filter-reset-button').on('click', function () {
            if ($('#filters-form').length) {
                $('#filters-form')[0].reset();
            }
            fetchReports();
        });

        $('#export-csv-button').on('click', function() {
            const params = new URLSearchParams();
            if ($('#class-filter').val()) params.append('class_id', $('#class-filter').val());
            if ($('#date-start-filter').val()) params.append('start_date', $('#date-start-filter').val());
            if ($('#date-end-filter').val()) params.append('end_date', $('#date-end-filter').val());
            if ($('#reason-filter').val()) params.append('reason_category', $('#reason-filter').val());
            if ($('#status-filter').val()) params.append('status', $('#status-filter').val());
            const exportUrl = `${API_BASE_URL}/reports/export?${params.toString()}`;

            showLoading(true);
            fetch(exportUrl, { headers: { 'Authorization': `Bearer ${state.token}` } })
                .then(res => {
                    if (!res.ok) { return res.json().then(err => { throw new Error(err.detail || 'CSVのダウンロードに失敗しました。') }); }
                    const disposition = res.headers.get('Content-Disposition');
                    let filename = `reports_${new Date().toISOString().slice(0, 10)}.csv`;
                    if (disposition && disposition.indexOf('attachment') !== -1) {
                        const filenameRegex = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/;
                        const matches = filenameRegex.exec(disposition);
                        if (matches != null && matches[1]) { filename = matches[1].replace(/['"]/g, ''); }
                    }
                    return res.blob().then(blob => ({ blob, filename }));
                })
                .then(({ blob, filename }) => {
                    const url = window.URL.createObjectURL(blob); const a = document.createElement('a'); a.style.display = 'none'; a.href = url; a.download = filename; document.body.appendChild(a); a.click(); window.URL.revokeObjectURL(url); a.remove();
                })
                .catch(err => { console.error("CSV Export failed:", err); alert(err.message); })
                .finally(() => showLoading(false));
        });

        $('#reports-table tbody').on('click', 'tr', function () {
            const rowData = state.dataTable.row(this).data();
            if (rowData) {
                displayReportDetails(rowData);
            }
        });

        // ▼▼▼ このイベントリスナーを新たに追加 ▼▼▼
        $('.chart-toggle-buttons').on('click', '.toggle-button', function() {
            // すべてのボタンから 'active' クラスを削除
            $('.toggle-button').removeClass('active');
            // クリックされたボタンに 'active' クラスを追加
            $(this).addClass('active');
            
            // 現在のデータを使ってグラフを再描画
            const allData = state.dataTable.rows().data().toArray();
            updateTrendsChart(allData);
        });

        reportsTableElement.on('click', '.btn-approve', function (e) {
            e.stopPropagation();
            const reportId = $(this).data('id');
            const row = state.dataTable.row($(this).parents('tr'));
            apiFetch(`/reports/${reportId}/confirm`, {
                method: 'PUT',
                body: { status: 'approved' },
            })
            .then(updatedReport => {
                row.data(updatedReport).draw(false);
                updateStats(state.dataTable.rows().data().toArray());
                showNotification(`ID:${reportId}の連絡を承認しました。`);
            })
            .catch(err => alert(`承認処理に失敗しました: ${err.message}`));
        });

        reportModal.on('click', function (event) {
            if ($(event.target).is('.modal-overlay, .modal-close-button')) {
                reportModal.addClass('hidden');
            }
        });
    }

    // --- アプリケーション開始 ---
    main();
});