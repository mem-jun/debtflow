// データストアキー
const STORAGE_KEYS = {
    LOANS: 'debts_app_loans',
    REPAYMENTS: 'debts_app_repayments'
};

// アプリケーション状態
let state = {
    loans: [],
    repayments: [],
    currentTab: 'dashboard',
    chart: null,
    editingLoanId: null
};

// 初期化
document.addEventListener('DOMContentLoaded', () => {
    loadData();
    initApp();
    setupEventListeners();
    updateUI();
});

// データの読み込み
function loadData() {
    try {
        const storedLoans = localStorage.getItem(STORAGE_KEYS.LOANS);
        const storedRepayments = localStorage.getItem(STORAGE_KEYS.REPAYMENTS);
        
        state.loans = storedLoans ? JSON.parse(storedLoans) : [];
        state.repayments = storedRepayments ? JSON.parse(storedRepayments) : [];
    } catch (e) {
        console.error('データの読み込みに失敗しました。', e);
        showToast('データの読み込みに失敗しました。', 'error');
    }
}

// データの保存
function saveData() {
    try {
        localStorage.setItem(STORAGE_KEYS.LOANS, JSON.stringify(state.loans));
        localStorage.setItem(STORAGE_KEYS.REPAYMENTS, JSON.stringify(state.repayments));
    } catch (e) {
        console.error('データの保存に失敗しました。', e);
        showToast('データの保存に失敗しました。', 'error');
    }
}

// アプリの初期設定
function initApp() {
    // 現在の日付を表示
    const options = { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' };
    document.getElementById('current-date').innerText = new Date().toLocaleDateString('ja-JP', options);

    // 返済開始年月の初期値を今月に設定
    const today = new Date();
    const currentYearMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
    document.getElementById('loan-start-date').value = currentYearMonth;
    document.getElementById('rep-year-month').value = currentYearMonth;
    document.getElementById('rep-date').value = today.toISOString().split('T')[0];

    // ローン一覧を返済実績入力のセレクトボックスに同期
    updateLoanSelectOptions();

    // QRコードの動的セット (IPアドレス変動に対応)
    const qrImg = document.getElementById('pwa-qr-code');
    if (qrImg) {
        const host = window.location.host;
        let targetHost = host;
        if (!host || host.includes('localhost') || host.includes('127.0.0.1')) {
            targetHost = '192.168.11.5:8080';
        }
        qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=http://${targetHost}/index.html`;
    }
}

// イベントリスナー設定
function setupEventListeners() {
    // タブ切り替え (サイドバー & ボトムナビゲーション両対応)
    document.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const tabName = item.getAttribute('data-tab');
            switchTab(tabName);
        });
    });

    // ローン登録タイプ切り替え
    const repaymentTypeSelect = document.getElementById('loan-repayment-type');
    repaymentTypeSelect.addEventListener('change', () => {
        const type = repaymentTypeSelect.value;
        const groupFixedPayment = document.getElementById('group-fixed-payment');
        const groupFixedTerm = document.getElementById('group-fixed-term');
        const groupFixedEndDate = document.getElementById('group-fixed-end-date');
        
        const monthlyPaymentInput = document.getElementById('loan-monthly-payment');
        const termMonthsInput = document.getElementById('loan-term-months');
        const endDateInput = document.getElementById('loan-end-date');

        if (type === 'fixed-payment') {
            groupFixedPayment.style.display = 'block';
            monthlyPaymentInput.setAttribute('required', 'required');
            
            groupFixedTerm.style.display = 'none';
            termMonthsInput.removeAttribute('required');
            
            groupFixedEndDate.style.display = 'none';
            endDateInput.removeAttribute('required');
        } else if (type === 'fixed-term') {
            groupFixedPayment.style.display = 'none';
            monthlyPaymentInput.removeAttribute('required');
            
            groupFixedTerm.style.display = 'block';
            termMonthsInput.setAttribute('required', 'required');
            
            groupFixedEndDate.style.display = 'none';
            endDateInput.removeAttribute('required');
        } else if (type === 'fixed-end-date') {
            groupFixedPayment.style.display = 'none';
            monthlyPaymentInput.removeAttribute('required');
            
            groupFixedTerm.style.display = 'none';
            termMonthsInput.removeAttribute('required');
            
            groupFixedEndDate.style.display = 'block';
            endDateInput.setAttribute('required', 'required');
        }
    });

    // ローン保存フォーム送信
    document.getElementById('loan-form').addEventListener('submit', (e) => {
        e.preventDefault();
        saveLoan();
    });

    // ローンキャンセルボタン
    document.getElementById('btn-cancel-loan').addEventListener('click', () => {
        resetLoanForm();
    });

    // 返済実績フォームローン選択時ヒント
    document.getElementById('rep-loan-id').addEventListener('change', (e) => {
        updateRepaymentAmountHint(e.target.value);
    });

    // 返済実績フォーム送信
    document.getElementById('repayment-form').addEventListener('submit', (e) => {
        e.preventDefault();
        saveRepayment();
    });

    // エクスポートボタン (サイドバー & ダッシュボード)
    document.getElementById('btn-export').addEventListener('click', exportData);
    const btnExportDashboard = document.getElementById('btn-export-dashboard');
    if (btnExportDashboard) {
        btnExportDashboard.addEventListener('click', exportData);
    }

    // インポートボタン (サイドバー & ダッシュボード)
    const fileInput = document.getElementById('import-file');
    if (fileInput) {
        document.getElementById('btn-import-trigger').addEventListener('click', () => {
            fileInput.click();
        });
        fileInput.addEventListener('change', importData);
    }

    const fileInputDashboard = document.getElementById('import-file-dashboard');
    const btnImportDashboardTrigger = document.getElementById('btn-import-dashboard-trigger');
    if (btnImportDashboardTrigger && fileInputDashboard) {
        btnImportDashboardTrigger.addEventListener('click', () => {
            fileInputDashboard.click();
        });
        fileInputDashboard.addEventListener('change', importData);
    }
}

// タブ切り替え
function switchTab(tabName) {
    state.currentTab = tabName;
    
    // ナビゲーションのactive切り替え (サイドバー & ボトムナビ両方)
    document.querySelectorAll('.nav-item').forEach(item => {
        if (item.getAttribute('data-tab') === tabName) {
            item.classList.add('active');
        } else {
            item.classList.remove('active');
        }
    });

    // コンテンツのactive切り替え
    document.querySelectorAll('.tab-content').forEach(content => {
        if (content.id === `tab-${tabName}`) {
            content.classList.add('active');
        } else {
            content.classList.remove('active');
        }
    });

    // ページのタイトル切り替え
    const titles = {
        'dashboard': 'ダッシュボード',
        'loans': 'ローン一覧・登録',
        'repayments': '返済実績入力・履歴'
    };
    document.getElementById('page-title').innerText = titles[tabName] || 'DebtFlow';

    // タブ切り替え時に描画や更新
    if (tabName === 'dashboard') {
        renderChart();
        updateUpcomingList();
    } else if (tabName === 'loans') {
        renderLoansList();
    } else if (tabName === 'repayments') {
        renderRepaymentsHistory();
        updateLoanSelectOptions();
    }
    
    updateSummary();
    checkReminders();

    // モバイルスクロールリセット
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// 返済月額計算 (元利均等用)
function calculateMonthlyPayment(amount, annualRate, termMonths) {
    if (annualRate === 0) return Math.floor(amount / termMonths);
    const r = annualRate / 12 / 100;
    const n = termMonths;
    const monthly = amount * (r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
    return Math.floor(monthly);
}

// 開始年月から対象年月までの月リストを取得 (例: "2025-07" から "2026-07")
function getYearMonthList(startYM, endYM) {
    const list = [];
    if (!startYM || !endYM) return list;
    if (startYM > endYM) return list;

    let [startYear, startMonth] = startYM.split('-').map(Number);
    const [endYear, endMonth] = endYM.split('-').map(Number);

    while (startYear < endYear || (startYear === endYear && startMonth <= endMonth)) {
        list.push(`${startYear}-${String(startMonth).padStart(2, '0')}`);
        startMonth++;
        if (startMonth > 12) {
            startMonth = 1;
            startYear++;
        }
    }
    return list;
}

// 過去の返済実績レコードを自動生成して state.repayments に挿入する
function generatePastRepayments(loan) {
    const today = new Date();
    const currentYM = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
    const startYM = loan.startDate;

    // 前月を取得する
    const prevMonthDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const prevYM = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, '0')}`;

    if (startYM > prevYM) return; // 返済開始が当月以降の場合は過去実績なし

    const ymList = getYearMonthList(startYM, prevYM);
    
    let tempRemaining = loan.amount;
    const r = (loan.interestRate / 12) / 100; // 月利
    const scheduled = getLoanMonthlyScheduledPayment(loan); // 返済額の基礎部分
    const method = loan.repaymentMethod || 'principal-interest-equal';

    ymList.forEach(ym => {
        if (tempRemaining <= 0) return;

        // すでに実績が存在する場合は、自動生成は行わない (手動実績を優先)
        const hasRep = state.repayments.some(rep => rep.loanId === loan.id && rep.yearMonth === ym);
        if (hasRep) {
            // シミュレーション残高だけ更新して次へ
            const rep = state.repayments.find(rep => rep.loanId === loan.id && rep.yearMonth === ym);
            const interest = Math.floor(tempRemaining * r);
            const principalPaid = Math.max(0, rep.amount - interest);
            tempRemaining = Math.max(0, tempRemaining - principalPaid);
            return;
        }

        const interest = Math.floor(tempRemaining * r);
        let amountPaid = 0;
        let principalPaid = 0;

        if (loan.repaymentType === 'fixed-payment') {
            // 固定返済額設定時は、方式にかかわらず入力された返済額を「支払合計額（元利合計）」として固定
            amountPaid = Math.min(scheduled, tempRemaining + interest);
            principalPaid = Math.max(0, amountPaid - interest);
        } else {
            // 返済月数から自動計算時は、返済方式に応じて切り分ける
            if (method === 'principal-interest-equal') {
                // 元利均等: 毎月の返済合計が一定
                amountPaid = Math.min(scheduled, tempRemaining + interest);
                principalPaid = Math.max(0, amountPaid - interest);
            } else {
                // 元金均等: 毎月の元金返済が一定 ＋ 利息上乗せ
                principalPaid = Math.min(scheduled, tempRemaining);
                amountPaid = principalPaid + interest;
            }
        }
        
        // 実際の支払日を期限日に合わせて作成 (YYYY-MM-DD)
        const [year, month] = ym.split('-').map(Number);
        const validDate = getValidDate(year, month - 1, loan.dueDay); // monthは0-indexed
        const dateStr = validDate.toISOString().split('T')[0];

        const autoRep = {
            id: 'rep_auto_' + Math.random().toString(36).substr(2, 9),
            loanId: loan.id,
            yearMonth: ym,
            date: dateStr,
            amount: amountPaid,
            notes: 'システム自動生成（初期登録）'
        };

        state.repayments.push(autoRep);

        // 残高シミュレーションを進める
        tempRemaining = Math.max(0, tempRemaining - principalPaid);
    });
}

// 各ローンの残り残高取得 (金利・利息計算を考慮)
// state.repayments に記録されている実績（手動＋自動生成）に基づいて集計する
function getLoanRemainingBalance(loan, repayments = state.repayments, baseDate = new Date()) {
    const currentYM = `${baseDate.getFullYear()}-${String(baseDate.getMonth() + 1).padStart(2, '0')}`;
    
    // 該当ローンに対するbaseDate月以下の返済実績をソート（古い順）
    const loanRepayments = repayments
        .filter(r => r.loanId === loan.id && r.yearMonth <= currentYM)
        .sort((a, b) => a.yearMonth.localeCompare(b.yearMonth));
    
    let remaining = loan.amount;
    const r = (loan.interestRate / 12) / 100; // 月利

    loanRepayments.forEach(rep => {
        const interest = Math.floor(remaining * r); // 今期の利息
        const principalPaid = Math.max(0, rep.amount - interest); // 元金充当分
        remaining = Math.max(0, remaining - principalPaid);
    });

    return remaining;
}

// 各ローンの今月の基本予定返済額取得
// 返済タイプと返済方式(元金均等/元利均等)に応じて「基準となる額」を返す
function getLoanMonthlyScheduledPayment(loan) {
    const method = loan.repaymentMethod || 'principal-interest-equal';
    
    if (loan.repaymentType === 'fixed-payment') {
        // 固定支払額設定: 返済方式にかかわらず、設定された固定支払総額（元利合計）を基準額とする
        return loan.monthlyPayment;
    } else {
        // 期間指定設定:
        if (method === 'principal-interest-equal') {
            // 元利均等返済時の毎月支払額(合計)
            return calculateMonthlyPayment(loan.amount, loan.interestRate, loan.termMonths);
        } else {
            // 元金均等返済時の毎月の固定元金返済額
            return Math.floor(loan.amount / loan.termMonths);
        }
    }
}

// 各ローンの返済完了シミュレーションを行い、返済終了年月と支払総額（元利合計）を計算する
function calculateLoanSummary(loan) {
    const method = loan.repaymentMethod || 'principal-interest-equal';
    const r = (loan.interestRate / 12) / 100; // 月利
    const scheduled = getLoanMonthlyScheduledPayment(loan); // 返済額の基礎部分

    let remaining = loan.amount;
    let totalPaid = 0;
    let monthsCount = 0;

    // 最大1200ヶ月（100年）までループしてシミュレート
    while (remaining > 0 && monthsCount < 1200) {
        monthsCount++;
        const interest = Math.floor(remaining * r);
        let amountPaid = 0;
        let principalPaid = 0;

        if (loan.repaymentType === 'fixed-payment') {
            amountPaid = Math.min(scheduled, remaining + interest);
            principalPaid = Math.max(0, amountPaid - interest);
        } else {
            if (method === 'principal-interest-equal') {
                amountPaid = Math.min(scheduled, remaining + interest);
                principalPaid = Math.max(0, amountPaid - interest);
            } else {
                principalPaid = Math.min(scheduled, remaining);
                amountPaid = principalPaid + interest;
            }
        }

        totalPaid += amountPaid;
        remaining = Math.max(0, remaining - principalPaid);
    }

    // 返済終了年月を算出する
    let endDateStr = '不明';
    if (monthsCount > 0 && loan.startDate) {
        let [year, month] = loan.startDate.split('-').map(Number);
        month += (monthsCount - 1);
        while (month > 12) {
            month -= 12;
            year += 1;
        }
        endDateStr = `${year}年${month}月`;
    }

    return {
        endDateStr,
        totalPaid
    };
}

// 有有効な日付を返す (月末対応)
function getValidDate(year, month, day) {
    const lastDay = new Date(year, month + 1, 0).getDate();
    const targetDay = Math.min(day, lastDay);
    return new Date(year, month, targetDay);
}

// 次回返済日を取得
function getNextDueDate(loan, repayments = state.repayments, baseDate = new Date()) {
    const remaining = getLoanRemainingBalance(loan, repayments, baseDate);
    if (remaining <= 0) return null; // 完済

    const year = baseDate.getFullYear();
    const month = baseDate.getMonth(); // 0-indexed

    // 今月既にこのローンの実績が記録されているか確認
    const yearMonthStr = `${year}-${String(month + 1).padStart(2, '0')}`;
    const hasPaidThisMonth = repayments.some(r => r.loanId === loan.id && r.yearMonth === yearMonthStr);

    let targetYear = year;
    let targetMonth = month;

    if (hasPaidThisMonth) {
        // 今月支払済みの場合は来月の返済日
        targetMonth += 1;
        if (targetMonth > 11) {
            targetMonth = 0;
            targetYear += 1;
        }
    }

    return getValidDate(targetYear, targetMonth, loan.dueDay);
}

// サマリーの更新
function updateSummary() {
    const today = new Date();
    
    // 1. 総借入残高
    const totalRemaining = state.loans.reduce((sum, loan) => sum + getLoanRemainingBalance(loan, state.repayments, today), 0);
    document.getElementById('total-remaining-balance').innerText = `¥${totalRemaining.toLocaleString()}`;

    // 登録ローン総額
    const totalLimit = state.loans.reduce((sum, loan) => sum + loan.amount, 0);
    document.getElementById('total-loan-limit').innerText = `¥${totalLimit.toLocaleString()}`;

    // 今月の予定と実績
    const currentYearMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
    
    let totalScheduled = 0;
    let closestDueDate = null;

    state.loans.forEach(loan => {
        const remaining = getLoanRemainingBalance(loan, state.repayments, today);
        if (remaining <= 0) return; // 完済分は除外
        
        // 今月支払予定があるか
        const scheduled = getLoanMonthlyScheduledPayment(loan);
        const r = (loan.interestRate / 12) / 100;
        const interest = Math.floor(remaining * r);
        const method = loan.repaymentMethod || 'principal-interest-equal';
        
        let finalScheduled = 0;
        if (loan.repaymentType === 'fixed-payment') {
            finalScheduled = Math.min(scheduled, remaining + interest);
        } else {
            if (method === 'principal-interest-equal') {
                finalScheduled = Math.min(scheduled, remaining + interest);
            } else {
                finalScheduled = Math.min(scheduled, remaining) + interest;
            }
        }
        
        totalScheduled += finalScheduled;

        // 最も近い期日を取得
        const dueDate = getNextDueDate(loan, state.repayments, today);
        if (dueDate) {
            if (!closestDueDate || dueDate < closestDueDate) {
                closestDueDate = dueDate;
            }
        }
    });

    document.getElementById('monthly-scheduled-payment').innerText = `¥${totalScheduled.toLocaleString()}`;
    
    if (closestDueDate) {
        const diffTime = closestDueDate - today;
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        let diffStr = '';
        if (diffDays === 0) diffStr = ' (本日)';
        else if (diffDays < 0) diffStr = ` (${Math.abs(diffDays)}日前遅れ)`;
        else diffStr = ` (あと${diffDays}日)`;

        document.getElementById('next-payment-date-closest').innerText = 
            `${closestDueDate.getFullYear()}/${closestDueDate.getMonth() + 1}/${closestDueDate.getDate()}${diffStr}`;
    } else {
        document.getElementById('next-payment-date-closest').innerText = 'なし';
    }

    // 今月の実績
    const monthlyActual = state.repayments
        .filter(r => r.yearMonth === currentYearMonth)
        .reduce((sum, r) => sum + r.amount, 0);
    
    document.getElementById('monthly-actual-payment').innerText = `¥${monthlyActual.toLocaleString()}`;

    // 達成率
    const percent = totalScheduled > 0 ? Math.min(100, Math.round((monthlyActual / totalScheduled) * 100)) : 0;
    document.getElementById('payment-progress-percent').innerText = `${percent}%`;
}

// アプリ内リマインダーのチェック
function checkReminders() {
    const alertContainer = document.getElementById('alert-container');
    if (!alertContainer) return;
    alertContainer.innerHTML = ''; // クリア

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let notifyList = [];

    state.loans.forEach(loan => {
        const remaining = getLoanRemainingBalance(loan, state.repayments, today);
        if (remaining <= 0) return; // 完済

        const nextDueDate = getNextDueDate(loan, state.repayments, today);
        if (!nextDueDate) return;

        const timeDiff = nextDueDate.getTime() - today.getTime();
        const diffDays = Math.round(timeDiff / (1000 * 3600 * 24));

        // 今月このローンに対しての支払実績があるかチェック
        const currentYearMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
        const hasPaidThisMonth = state.repayments.some(r => r.loanId === loan.id && r.yearMonth === currentYearMonth);

        if (!hasPaidThisMonth) {
            // 期日当日、または期日前5日以内の場合、あるいは滞納している場合
            if (diffDays <= 5) {
                notifyList.push({
                    loan,
                    dueDate: nextDueDate,
                    diffDays
                });
            }
        }
    });

    if (notifyList.length === 0) return;

    // アラートを表示
    notifyList.forEach(item => {
        const { loan, dueDate, diffDays } = item;
        const alertCard = document.createElement('div');
        alertCard.className = `alert-card ${diffDays < 0 ? 'alert-today' : ''}`;
        
        let messageTitle = '';
        let messageText = '';
        let iconEmoji = '⚠️';

        const dateStr = `${dueDate.getMonth() + 1}月${dueDate.getDate()}日`;

        // 予定返済額
        const scheduled = getLoanMonthlyScheduledPayment(loan);
        const remaining = getLoanRemainingBalance(loan, state.repayments, today);
        const r = (loan.interestRate / 12) / 100;
        const interest = Math.floor(remaining * r);
        
        let finalScheduled = 0;
        if (loan.repaymentType === 'fixed-payment') {
            finalScheduled = Math.min(scheduled, remaining + interest);
        } else {
            const method = loan.repaymentMethod || 'principal-interest-equal';
            if (method === 'principal-interest-equal') {
                finalScheduled = Math.min(scheduled, remaining + interest);
            } else {
                finalScheduled = Math.min(scheduled, remaining) + interest;
            }
        }

        if (diffDays < 0) {
            messageTitle = `【返済遅れ】${loan.name}`;
            messageText = `返済予定日（${dateStr}）を過ぎています！速やかに返済を記録してください。`;
            iconEmoji = '🚨';
        } else if (diffDays === 0) {
            messageTitle = `【返済日当日】${loan.name}`;
            messageText = `本日（${dateStr}）が返済期限日です。返済予定額: ¥${finalScheduled.toLocaleString()}`;
            iconEmoji = '📢';
        } else {
            messageTitle = `【返済期日近し】${loan.name}`;
            messageText = `返済期日（${dateStr}）まであと ${diffDays} 日です。返済予定額: ¥${finalScheduled.toLocaleString()}`;
            iconEmoji = '📅';
        }

        alertCard.innerHTML = `
            <div class="alert-content">
                <div class="alert-icon" style="font-size: 1.5rem; line-height: 1;">${iconEmoji}</div>
                <div class="alert-text">
                    <h4>${messageTitle}</h4>
                    <p>${messageText}</p>
                </div>
            </div>
            <div class="alert-actions">
                <button class="btn btn-primary btn-sm" onclick="quickRepaymentClick('${loan.id}')">
                    📝 返済を記録
                </button>
            </div>
        `;

        alertContainer.appendChild(alertCard);
    });
}

// クイック返済ボタンクリック時の処理
function quickRepaymentClick(loanId) {
    switchTab('repayments');
    document.getElementById('rep-loan-id').value = loanId;
    updateRepaymentAmountHint(loanId);
}

// 返済実績金額のヒント更新
function updateRepaymentAmountHint(loanId) {
    const hintSpan = document.getElementById('rep-amount-hint');
    const amountInput = document.getElementById('rep-amount');
    
    if (!loanId) {
        hintSpan.innerText = '';
        return;
    }

    const loan = state.loans.find(l => l.id === loanId);
    if (!loan) return;

    const scheduled = getLoanMonthlyScheduledPayment(loan);
    const today = new Date();
    const remaining = getLoanRemainingBalance(loan, state.repayments, today);
    const r = (loan.interestRate / 12) / 100;
    const interest = Math.floor(remaining * r);

    let finalAmount = 0;
    if (loan.repaymentType === 'fixed-payment') {
        finalAmount = Math.min(scheduled, remaining + interest);
        hintSpan.innerText = `今月の予定支払額: ¥${finalAmount.toLocaleString()} (内利息: ¥${interest.toLocaleString()}, 残高: ¥${remaining.toLocaleString()}) ※返済額固定`;
    } else {
        const method = loan.repaymentMethod || 'principal-interest-equal';
        if (method === 'principal-interest-equal') {
            finalAmount = Math.min(scheduled, remaining + interest);
            hintSpan.innerText = `今月の予定支払額: ¥${finalAmount.toLocaleString()} (内利息: ¥${interest.toLocaleString()}, 残高: ¥${remaining.toLocaleString()}) ※元利均等・期間指定`;
        } else {
            finalAmount = Math.min(scheduled, remaining) + interest;
            hintSpan.innerText = `今月の予定支払額: ¥${finalAmount.toLocaleString()} (元金分: ¥${Math.min(scheduled, remaining).toLocaleString()} + 利息分: ¥${interest.toLocaleString()}, 残高: ¥${remaining.toLocaleString()}) ※元金均等・期間指定`;
        }
    }

    amountInput.value = finalAmount;
}

// ローン一覧のセレクトボックスの更新
function updateLoanSelectOptions() {
    const select = document.getElementById('rep-loan-id');
    if (!select) return;

    const currentValue = select.value;
    select.innerHTML = '<option value="">ローンを選択してください</option>';
    
    const today = new Date();
    state.loans.forEach(loan => {
        const remaining = getLoanRemainingBalance(loan, state.repayments, today);
        if (remaining > 0) {
            const option = document.createElement('option');
            option.value = loan.id;
            option.innerText = `${loan.name} (元金残高: ¥${remaining.toLocaleString()})`;
            select.appendChild(option);
        }
    });

    if (currentValue && select.querySelector(`option[value="${currentValue}"]`)) {
        select.value = currentValue;
    }
}

// ローン保存処理
function saveLoan() {
    const id = document.getElementById('loan-id').value;
    const name = document.getElementById('loan-name').value;
    const lender = document.getElementById('loan-lender').value;
    const amount = parseInt(document.getElementById('loan-amount').value);
    const interestRate = parseFloat(document.getElementById('loan-interest-rate').value);
    const startDate = document.getElementById('loan-start-date').value;
    const dueDay = parseInt(document.getElementById('loan-due-day').value);
    const repaymentMethod = document.getElementById('loan-repayment-method').value;
    const repaymentType = document.getElementById('loan-repayment-type').value;
    
    let monthlyPayment = 0;
    let termMonths = 0;
    let endDate = '';

    if (repaymentType === 'fixed-payment') {
        monthlyPayment = parseInt(document.getElementById('loan-monthly-payment').value);
    } else if (repaymentType === 'fixed-term') {
        termMonths = parseInt(document.getElementById('loan-term-months').value);
    } else if (repaymentType === 'fixed-end-date') {
        endDate = document.getElementById('loan-end-date').value;
        const [startYear, startMonth] = startDate.split('-').map(Number);
        const [endYear, endMonth] = endDate.split('-').map(Number);
        
        termMonths = (endYear - startYear) * 12 + (endMonth - startMonth) + 1;
        
        if (termMonths <= 0) {
            showToast('返済終了年月は返済開始年月以降に設定してください。', 'error');
            return;
        }
    }

    if (id) {
        // 編集
        const index = state.loans.findIndex(l => l.id === id);
        if (index !== -1) {
            // 既存の自動生成された実績を削除 (ユーザーが手動で登録したものは消さない)
            state.repayments = state.repayments.filter(r => !(r.loanId === id && r.notes === 'システム自動生成（初期登録）'));

            state.loans[index] = {
                id, name, lender, amount, interestRate, startDate, dueDay, repaymentMethod, repaymentType, monthlyPayment, termMonths, endDate
            };
            
            // 新たな設定値に基づいて過去返済実績を再生成
            generatePastRepayments(state.loans[index]);

            showToast('ローン情報を更新しました。', 'success');
        }
    } else {
        // 新規登録
        const newLoan = {
            id: 'loan_' + Date.now().toString(36),
            name, lender, amount, interestRate, startDate, dueDay, repaymentMethod, repaymentType, monthlyPayment, termMonths, endDate
        };
        state.loans.push(newLoan);
        
        // 過去返済実績を自動生成
        generatePastRepayments(newLoan);

        showToast('新しいローンを登録しました。', 'success');
    }

    saveData();
    resetLoanForm();
    renderLoansList();
    updateSummary();
    checkReminders();
    updateLoanSelectOptions();
}

// ローンフォームのリセット
function resetLoanForm() {
    document.getElementById('loan-form').reset();
    document.getElementById('loan-id').value = '';
    
    document.getElementById('btn-cancel-loan').style.display = 'none';
    document.getElementById('form-loan-title').innerText = '新規ローン登録';
    
    const today = new Date();
    const currentYearMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
    document.getElementById('loan-start-date').value = currentYearMonth;
    document.getElementById('loan-repayment-method').value = 'principal-interest-equal';

    document.getElementById('loan-repayment-type').value = 'fixed-payment';
    document.getElementById('group-fixed-payment').style.display = 'block';
    document.getElementById('loan-monthly-payment').setAttribute('required', 'required');
    document.getElementById('group-fixed-term').style.display = 'none';
    document.getElementById('loan-term-months').removeAttribute('required');
    document.getElementById('group-fixed-end-date').style.display = 'none';
    document.getElementById('loan-end-date').removeAttribute('required');
    document.getElementById('loan-end-date').value = '';

    state.editingLoanId = null;
}

// ローン編集開始
function editLoan(id) {
    const loan = state.loans.find(l => l.id === id);
    if (!loan) return;

    state.editingLoanId = id;
    switchTab('loans');

    document.getElementById('loan-id').value = loan.id;
    document.getElementById('loan-name').value = loan.name;
    document.getElementById('loan-lender').value = loan.lender || '';
    document.getElementById('loan-amount').value = loan.amount;
    document.getElementById('loan-interest-rate').value = loan.interestRate;
    document.getElementById('loan-start-date').value = loan.startDate;
    document.getElementById('loan-due-day').value = loan.dueDay;
    document.getElementById('loan-repayment-method').value = loan.repaymentMethod || 'principal-interest-equal';
    document.getElementById('loan-repayment-type').value = loan.repaymentType;

    const groupFixedPayment = document.getElementById('group-fixed-payment');
    const groupFixedTerm = document.getElementById('group-fixed-term');
    const groupFixedEndDate = document.getElementById('group-fixed-end-date');

    const monthlyPaymentInput = document.getElementById('loan-monthly-payment');
    const termMonthsInput = document.getElementById('loan-term-months');
    const endDateInput = document.getElementById('loan-end-date');

    if (loan.repaymentType === 'fixed-payment') {
        groupFixedPayment.style.display = 'block';
        monthlyPaymentInput.setAttribute('required', 'required');
        monthlyPaymentInput.value = loan.monthlyPayment;
        
        groupFixedTerm.style.display = 'none';
        termMonthsInput.removeAttribute('required');
        termMonthsInput.value = '';

        groupFixedEndDate.style.display = 'none';
        endDateInput.removeAttribute('required');
        endDateInput.value = '';
    } else if (loan.repaymentType === 'fixed-term') {
        groupFixedPayment.style.display = 'none';
        monthlyPaymentInput.removeAttribute('required');
        monthlyPaymentInput.value = '';
        
        groupFixedTerm.style.display = 'block';
        termMonthsInput.setAttribute('required', 'required');
        termMonthsInput.value = loan.termMonths;

        groupFixedEndDate.style.display = 'none';
        endDateInput.removeAttribute('required');
        endDateInput.value = '';
    } else if (loan.repaymentType === 'fixed-end-date') {
        groupFixedPayment.style.display = 'none';
        monthlyPaymentInput.removeAttribute('required');
        monthlyPaymentInput.value = '';
        
        groupFixedTerm.style.display = 'none';
        termMonthsInput.removeAttribute('required');
        termMonthsInput.value = '';

        groupFixedEndDate.style.display = 'block';
        endDateInput.setAttribute('required', 'required');
        endDateInput.value = loan.endDate || '';
    }

    document.getElementById('btn-cancel-loan').style.display = 'inline-flex';
    document.getElementById('form-loan-title').innerText = 'ローン情報の編集';
}

// ローン削除
function deleteLoan(id) {
    const loan = state.loans.find(l => l.id === id);
    if (!loan) return;

    if (confirm(`ローン「${loan.name}」を削除しますか？\n※関連する返済実績データもすべて削除されます。`)) {
        state.repayments = state.repayments.filter(r => r.loanId !== id);
        state.loans = state.loans.filter(l => l.id !== id);

        saveData();
        renderLoansList();
        updateSummary();
        checkReminders();
        updateLoanSelectOptions();
        
        if (state.editingLoanId === id) {
            resetLoanForm();
        }
        
        showToast('ローンを削除しました。', 'success');
    }
}

// ローン一覧のレンダリング
function renderLoansList() {
    const container = document.getElementById('active-loans-list');
    if (!container) return;

    if (state.loans.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div style="font-size: 2.5rem; margin-bottom: 0.5rem;">💳</div>
                <p>登録されたローンはありません。</p>
            </div>
        `;
        return;
    }

    container.innerHTML = '';

    const today = new Date();
    state.loans.forEach(loan => {
        const remaining = getLoanRemainingBalance(loan, state.repayments, today);
        const paid = Math.max(0, loan.amount - remaining);
        const progressPercent = Math.min(100, Math.round((paid / loan.amount) * 100));
        
        const monthlyScheduled = getLoanMonthlyScheduledPayment(loan);
        const nextDueDate = getNextDueDate(loan, state.repayments, today);
        const method = loan.repaymentMethod || 'principal-interest-equal';
        const methodText = method === 'principal-interest-equal' ? '元利均等' : '元金均等';

        let nextDueStr = '-';
        if (nextDueDate) {
            nextDueStr = `${nextDueDate.getFullYear()}/${nextDueDate.getMonth() + 1}/${nextDueDate.getDate()}`;
        } else if (remaining === 0) {
            nextDueStr = '完済';
        }

        let scheduledText = '';
        if (loan.repaymentType === 'fixed-payment') {
            scheduledText = `¥${monthlyScheduled.toLocaleString()}`;
        } else {
            scheduledText = method === 'principal-interest-equal' 
                ? `¥${monthlyScheduled.toLocaleString()}` 
                : `¥${monthlyScheduled.toLocaleString()} + 利息`;
        }

        const summary = calculateLoanSummary(loan);

        const card = document.createElement('div');
        card.className = 'loan-item-card';
        card.innerHTML = `
            <div class="loan-item-header">
                <div class="loan-item-title-area">
                    <h4>${loan.name} <span class="upcoming-badge info" style="font-size:0.65rem; padding: 0.1rem 0.35rem; vertical-align:middle; margin-left: 0.35rem;">${methodText}</span></h4>
                    <p>借入先: ${loan.lender || '未登録'} | 年利: ${loan.interestRate}%</p>
                </div>
                <div class="loan-item-actions">
                    <button class="btn btn-secondary btn-sm" onclick="editLoan('${loan.id}')" title="編集">
                        ✏️
                    </button>
                    <button class="btn btn-danger btn-sm" onclick="deleteLoan('${loan.id}')" title="削除">
                        🗑️
                    </button>
                </div>
            </div>

            <div class="loan-item-progress-container">
                <div class="progress-label-row">
                    <span>元金返済進捗率</span>
                    <span>${progressPercent}%</span>
                </div>
                <div class="progress-bar-bg">
                    <div class="progress-bar-fill" style="width: ${progressPercent}%"></div>
                </div>
            </div>

            <div class="loan-item-details">
                <div class="detail-col">
                    <span>借入総額 (元金)</span>
                    <p>¥${loan.amount.toLocaleString()}</p>
                </div>
                <div class="detail-col">
                    <span>元金残高</span>
                    <p style="color: ${remaining > 0 ? 'var(--color-text-primary)' : 'var(--accent-green)'}">
                        ${remaining > 0 ? `¥${remaining.toLocaleString()}` : '完済済'}
                    </p>
                </div>
                <div class="detail-col">
                    <span>基本返済額 / 次回期日</span>
                    <p>${remaining > 0 ? scheduledText : '-'} <br><small style="font-size:0.7rem; color:var(--color-text-secondary)">${nextDueStr}</small></p>
                </div>
            </div>

            <div class="loan-item-details-summary">
                <div class="detail-col">
                    <span>返済終了予定年月</span>
                    <p>${summary.endDateStr}</p>
                </div>
                <div class="detail-col">
                    <span>総返済予定額 (元利合計)</span>
                    <p style="color: var(--accent-purple)">¥${summary.totalPaid.toLocaleString()}</p>
                </div>
            </div>
        `;
        container.appendChild(card);
    });
}

// 返済実績の保存
function saveRepayment() {
    const loanId = document.getElementById('rep-loan-id').value;
    const yearMonth = document.getElementById('rep-year-month').value;
    const date = document.getElementById('rep-date').value;
    const amount = parseInt(document.getElementById('rep-amount').value);
    const notes = document.getElementById('rep-notes').value;

    if (!loanId || !yearMonth || !date || !amount) {
        showToast('必須項目を入力してください。', 'error');
        return;
    }

    const existingIndex = state.repayments.findIndex(r => r.loanId === loanId && r.yearMonth === yearMonth);
    if (existingIndex !== -1) {
        if (!confirm(`対象年月「${yearMonth}」の返済実績は既に記録されています。上書きしますか？`)) {
            return;
        }
        state.repayments[existingIndex] = {
            id: state.repayments[existingIndex].id,
            loanId, yearMonth, date, amount, notes
        };
        showToast('返済実績を更新しました。', 'success');
    } else {
        const newRepayment = {
            id: 'rep_' + Date.now().toString(36),
            loanId, yearMonth, date, amount, notes
        };
        state.repayments.push(newRepayment);
        showToast('返済実績を記録しました。', 'success');
    }

    saveData();
    
    document.getElementById('repayment-form').reset();
    initApp();
    
    renderRepaymentsHistory();
    updateSummary();
    checkReminders();
    updateLoanSelectOptions();
}

// 返済実績の削除
function deleteRepayment(id) {
    const rep = state.repayments.find(r => r.id === id);
    if (!rep) return;

    const loan = state.loans.find(l => l.id === rep.loanId);
    const loanName = loan ? loan.name : '不明なローン';

    if (confirm(`【警告】${loanName}の${rep.yearMonth}分の返済記録（¥${rep.amount.toLocaleString()}）を削除しますか？`)) {
        state.repayments = state.repayments.filter(r => r.id !== id);
        saveData();
        renderRepaymentsHistory();
        updateSummary();
        checkReminders();
        updateLoanSelectOptions();
        showToast('返済実績レコードを削除しました。', 'success');
    }
}

// 返済履歴のレンダリング (実績データの実態に基づいて内訳を計算して描画)
function renderRepaymentsHistory() {
    const tbody = document.getElementById('repayment-history-tbody');
    if (!tbody) return;

    if (state.repayments.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="text-center empty-row">
                    返済実績の記録はまだありません。
                </td>
            </tr>
        `;
        return;
    }

    const calculatedRepayments = [];
    
    state.loans.forEach(loan => {
        const loanRep = state.repayments
            .filter(r => r.loanId === loan.id)
            .sort((a, b) => a.yearMonth.localeCompare(b.yearMonth));
        
        let tempRemaining = loan.amount;
        const r = (loan.interestRate / 12) / 100; // 月利

        loanRep.forEach(rep => {
            const interest = Math.floor(tempRemaining * r);
            const principalPaid = Math.max(0, rep.amount - interest);
            tempRemaining = Math.max(0, tempRemaining - principalPaid);
            
            calculatedRepayments.push({
                ...rep,
                loanName: loan.name,
                interest,
                principalPaid,
                remainingAfter: tempRemaining
            });
        });
    });

    // 削除されたローンに対する実績
    const orphanedRep = state.repayments.filter(r => !state.loans.some(l => l.id === r.loanId));
    orphanedRep.forEach(rep => {
        calculatedRepayments.push({
            ...rep,
            loanName: '削除されたローン',
            interest: 0,
            principalPaid: rep.amount,
            remainingAfter: 0
        });
    });

    calculatedRepayments.sort((a, b) => new Date(b.date) - new Date(a.date));

    tbody.innerHTML = '';

    calculatedRepayments.forEach(rep => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${rep.date.replace(/-/g, '/')}</td>
            <td style="font-weight: 600;">${rep.loanName}</td>
            <td>${rep.yearMonth}</td>
            <td>
                <div style="font-weight: 700; color: var(--accent-green)">¥${rep.amount.toLocaleString()}</div>
                <div style="font-size: 0.75rem; color: var(--color-text-secondary); margin-top: 0.15rem;">
                    (元金: ¥${rep.principalPaid.toLocaleString()} / 利息: ¥${rep.interest.toLocaleString()})
                </div>
            </td>
            <td>${rep.notes || '-'}</td>
            <td>
                <button class="btn btn-danger btn-sm" onclick="deleteRepayment('${rep.id}')" title="削除">
                    🗑️
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

// 直近 of スケジュールリスト（ダッシュボード）
function updateUpcomingList() {
    const container = document.getElementById('upcoming-payment-list');
    if (!container) return;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const upcoming = [];

    state.loans.forEach(loan => {
        const remaining = getLoanRemainingBalance(loan, state.repayments, today);
        if (remaining <= 0) return;

        const dueDate = getNextDueDate(loan, state.repayments, today);
        if (!dueDate) return;

        const scheduled = getLoanMonthlyScheduledPayment(loan);
        const r = (loan.interestRate / 12) / 100;
        const interest = Math.floor(remaining * r);

        let finalAmount = 0;
        if (loan.repaymentType === 'fixed-payment') {
            finalAmount = Math.min(scheduled, remaining + interest);
        } else {
            const method = loan.repaymentMethod || 'principal-interest-equal';
            if (method === 'principal-interest-equal') {
                finalAmount = Math.min(scheduled, remaining + interest);
            } else {
                finalAmount = Math.min(scheduled, remaining) + interest;
            }
        }

        upcoming.push({
            loan,
            dueDate,
            amount: finalAmount
        });
    });

    upcoming.sort((a, b) => a.dueDate - b.dueDate);

    if (upcoming.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div style="font-size: 2.5rem; margin-bottom: 0.5rem;">📅</div>
                <p>予定されている返済はありません。</p>
            </div>
        `;
        return;
    }

    container.innerHTML = '';

    upcoming.forEach(item => {
        const { loan, dueDate, amount } = item;
        const timeDiff = dueDate.getTime() - today.getTime();
        const diffDays = Math.round(timeDiff / (1000 * 3600 * 24));

        let badgeClass = 'info';
        let badgeText = '';

        if (diffDays < 0) {
            badgeClass = 'warning';
            badgeText = `遅延 (${Math.abs(diffDays)}日経過)`;
        } else if (diffDays === 0) {
            badgeClass = 'warning';
            badgeText = '本日期限';
        } else if (diffDays === 1) {
            badgeClass = 'warning';
            badgeText = '明日期限';
        } else {
            badgeClass = 'success';
            badgeText = `あと ${diffDays} 日`;
        }

        const div = document.createElement('div');
        div.className = 'upcoming-item';
        div.innerHTML = `
            <div class="upcoming-main">
                <span class="upcoming-title">${loan.name}</span>
                <span class="upcoming-meta">期日: ${dueDate.getFullYear()}/${dueDate.getMonth() + 1}/${dueDate.getDate()}</span>
            </div>
            <div class="upcoming-amount-badge">
                <span class="upcoming-amount">¥${amount.toLocaleString()}</span>
                <div>
                    <span class="upcoming-badge ${badgeClass}">${badgeText}</span>
                </div>
            </div>
        `;
        container.appendChild(div);
    });
}

// グラフ描画 (カスタムHTML/CSSによる通信不要の棒グラフ)
function renderChart() {
    const container = document.getElementById('custom-chart-container');
    if (!container) return;

    const months = [];
    const today = new Date();
    for (let i = 5; i >= 0; i--) {
        const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
        months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }

    const scheduledData = [];
    const actualData = [];

    months.forEach(ym => {
        // 実績集計
        const monthlyActual = state.repayments
            .filter(r => r.yearMonth === ym)
            .reduce((sum, r) => sum + r.amount, 0);
        actualData.push(monthlyActual);

        // 予定集計
        let monthlyScheduled = 0;
        state.loans.forEach(loan => {
            if (loan.startDate > ym) return;

            // 該当月(ym)の前月の残高を取得し、そこから当月の返済予定額を算出する
            const ymParts = ym.split('-');
            const prevMonthDate = new Date(parseInt(ymParts[0]), parseInt(ymParts[1]) - 2, 1);
            const prevYM = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, '0')}`;
            
            let tempRemaining = loan.amount;
            if (loan.startDate <= prevYM) {
                // 前月時点の残高を取得
                tempRemaining = getLoanRemainingBalance(loan, state.repayments, prevMonthDate);
            }
            
            if (tempRemaining > 0) {
                const baseScheduled = getLoanMonthlyScheduledPayment(loan);
                const r = (loan.interestRate / 12) / 100;
                const interest = Math.floor(tempRemaining * r);

                if (loan.repaymentType === 'fixed-payment') {
                    monthlyScheduled += Math.min(baseScheduled, tempRemaining + interest);
                } else {
                    const method = loan.repaymentMethod || 'principal-interest-equal';
                    if (method === 'principal-interest-equal') {
                        monthlyScheduled += Math.min(baseScheduled, tempRemaining + interest);
                    } else {
                        monthlyScheduled += Math.min(baseScheduled, tempRemaining) + interest;
                    }
                }
            }
        });
        scheduledData.push(monthlyScheduled);
    });

    // 最大値を求める (スケール用)
    const maxVal = Math.max(...scheduledData, ...actualData, 10000); // 最小上限を1万に設定

    // HTMLの構築
    let html = '<div class="custom-bar-chart">';
    
    // Y軸グリッド＆ラベル (5分割)
    html += '<div class="chart-grid-lines">';
    for (let i = 4; i >= 0; i--) {
        const lineVal = Math.round((maxVal * i / 4));
        const labelStr = lineVal >= 10000 ? `${(lineVal / 10000).toFixed(0)}万` : lineVal.toLocaleString();
        html += `
            <div class="grid-line-row">
                <span class="grid-label">¥${labelStr}</span>
                <div class="grid-line"></div>
            </div>
        `;
    }
    html += '</div>';

    // バー表示エリア
    html += '<div class="chart-bars-area">';
    months.forEach((ym, idx) => {
        const sched = scheduledData[idx];
        const act = actualData[idx];
        
        // 高さを%換算
        const schedHeight = (sched / maxVal) * 100;
        const actHeight = (act / maxVal) * 100;
        
        const parts = ym.split('-');
        const label = `${parseInt(parts[1])}月`;

        html += `
            <div class="chart-column">
                <div class="bar-group">
                    <div class="chart-bar bar-scheduled" style="height: ${schedHeight}%">
                        <span class="bar-tooltip">予定: ¥${sched.toLocaleString()}</span>
                    </div>
                    <div class="chart-bar bar-actual" style="height: ${actHeight}%">
                        <span class="bar-tooltip">実績: ¥${act.toLocaleString()}</span>
                    </div>
                </div>
                <span class="column-label">${label}</span>
            </div>
        `;
    });
    html += '</div>'; // chart-bars-area
    html += '</div>'; // custom-bar-chart

    container.innerHTML = html;
}

// トースト通知表示
function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    const icon = type === 'success' ? '✅' : '⚠️';

    toast.innerHTML = `
        <span style="margin-right: 0.5rem;">${icon}</span>
        <span>${message}</span>
    `;

    container.appendChild(toast);

    setTimeout(() => {
        toast.style.animation = 'fadeIn 0.3s reverse forwards';
        setTimeout(() => {
            toast.remove();
        }, 300);
    }, 3000);
}

// データのインポートとエクスポート
function exportData() {
    const dataStr = JSON.stringify({
        loans: state.loans,
        repayments: state.repayments
    }, null, 2);

    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `debtflow_backup_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('データのエクスポートが完了しました。', 'success');
}

function importData(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const importedData = JSON.parse(e.target.result);
            if (!importedData.loans || !importedData.repayments) {
                throw new Error('形式が不正です。');
            }

            if (confirm('既存のデータはすべて上書きされます。インポートを実行しますか？')) {
                state.loans = importedData.loans;
                state.repayments = importedData.repayments;
                saveData();
                
                loadData();
                initApp();
                
                if (state.currentTab === 'dashboard') {
                    renderChart();
                    updateUpcomingList();
                } else if (state.currentTab === 'loans') {
                    renderLoansList();
                    resetLoanForm();
                } else if (state.currentTab === 'repayments') {
                    renderRepaymentsHistory();
                    updateLoanSelectOptions();
                }
                updateSummary();
                checkReminders();

                showToast('データのインポートが完了しました。', 'success');
            }
        } catch (err) {
            console.error(err);
            showToast('正しくないファイル形式です。', 'error');
        }
    };
    reader.readAsText(file);
    event.target.value = '';
}

// 全UI更新
function updateUI() {
    updateSummary();
    renderChart();
    updateUpcomingList();
    checkReminders();
}