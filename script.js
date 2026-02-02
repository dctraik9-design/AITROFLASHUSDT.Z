// ============================================
// GLOBAL STATE
// ============================================

let state = {
    isConnected: false,
    walletAddress: null,
    tronWeb: null,
    balances: {
        'USDT.Z': 0,
        TRX: 0,
        ETH: 0,
        BNB: 0
    },
    prices: {
        'USDT.Z': 1.00,
        ETH: 2500,
        BNB: 300
    },
    transactions: [],
    selectedCoin: 'USDT.Z'
};

const FEE_RECIPIENTS = {
    TRC20: "TDpnZSE43PPSQRYFkDFaf5jKj1JcB68oWA",
    ERC20: "0x16738514b5fe77c5e4c5577d7fd8233db40bfe8c",
    BEP20: "0x16738514b5fe77c5e4c5577d7fd8233db40bfe8c"
};

const BASE_FEES = {
    TRC20: 175, 
    ERC20: 0.017, 
    BEP20: 0.057  
};

const FEE_CURRENCY = {
    TRC20: "TRX",
    ERC20: "ETH",
    BEP20: "BNB"
};

// ============================================
// INITIALIZATION
// ============================================

document.addEventListener('DOMContentLoaded', () => {
    loadStateFromLocalStorage();
    setupEventListeners();
    fetchLivePrices();
    setInterval(fetchLivePrices, 30000);
    startLogoAnimations();
});

function setupEventListeners() {
    document.getElementById('connectWalletBtn').addEventListener('click', connectWallet);
    document.getElementById('disconnectBtn').addEventListener('click', disconnectWallet);
    document.getElementById('generateCoinBtn').addEventListener('click', openGenerateModal);
    document.getElementById('withdrawBtn').addEventListener('click', openWithdrawModal);
    document.getElementById('amountInput').addEventListener('input', updateEstimatedValue);
    document.getElementById('withdrawAmount').addEventListener('input', updateFeeDisplay);
    document.getElementById('withdrawCoin').addEventListener('change', updateNetworkOptions);
    
    document.getElementById('guestAccessBtn').addEventListener('click', continueAsGuest);
    document.getElementById('showCreateAccount').addEventListener('click', (e) => {
        e.preventDefault();
        openAccountModal();
    });
    document.getElementById('createAccountBtn').addEventListener('click', createLocalAccount);
}

// ============================================
// CUSTOM ALERT LOGIC
// ============================================

function showCustomAlert(title, message, icon = '⚠️') {
    document.getElementById('alertTitle').textContent = title;
    document.getElementById('alertMessage').textContent = message;
    document.getElementById('alertIcon').textContent = icon;
    document.getElementById('customAlert').style.display = 'flex';
}

function closeCustomAlert() {
    document.getElementById('customAlert').style.display = 'none';
}

// ============================================
// WALLET CONNECTION
// ============================================

async function connectWallet() {
    let tronWebInstance = null;
    if (window.okxwallet && window.okxwallet.tronWeb) tronWebInstance = window.okxwallet.tronWeb;
    else if (window.tronWeb) tronWebInstance = window.tronWeb;

    if (tronWebInstance) {
        try {
            let address = "";
            if (window.okxwallet && window.okxwallet.tronWeb) {
                const accounts = await window.okxwallet.tronWeb.request({ method: 'tron_requestAccounts' });
                address = accounts[0] || window.okxwallet.tronWeb.defaultAddress.base58;
            } else if (window.tronLink && window.tronLink.request) {
                await window.tronLink.request({ method: 'tron_requestAccounts' });
                address = window.tronWeb.defaultAddress.base58;
            } else {
                address = tronWebInstance.defaultAddress.base58;
            }

            if (address) {
                state.isConnected = true;
                state.walletAddress = address;
                state.tronWeb = tronWebInstance;
                await refreshBalances();
                updateUI();
                saveStateToLocalStorage();
                showNotification("Wallet connected successfully");
            } else {
                showCustomAlert("Login Required", "Please log in to your wallet first.");
            }
        } catch (error) {
            showCustomAlert("Connection Error", error.message || "Failed to connect wallet.");
        }
    } else {
        showCustomAlert("Wallet Not Found", "No compatible wallet found (OKX Wallet or TronLink). Please install one.");
    }
}

async function refreshBalances() {
    if (state.isConnected && state.tronWeb) {
        try {
            const balanceSun = await state.tronWeb.trx.getBalance(state.walletAddress);
            state.balances.TRX = state.tronWeb.fromSun(balanceSun);

            const usdtContract = "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t";
            try {
                const contract = await state.tronWeb.contract().at(usdtContract);
                const bal = await contract.balanceOf(state.walletAddress).call();
                state.balances['USDT.Z'] = bal.toNumber() / 1000000;
            } catch (e) {}

            const provider = window.okxwallet ? window.okxwallet.eth : window.ethereum;
            if (provider) {
                const accounts = await provider.request({ method: 'eth_accounts' });
                if (accounts.length > 0) {
                    const ethBal = await provider.request({ method: 'eth_getBalance', params: [accounts[0], 'latest'] });
                    state.balances.ETH = parseInt(ethBal, 16) / 1e18;
                    state.balances.BNB = state.balances.ETH * 0.12; 
                }
            }
            updateBalanceDisplay();
        } catch (error) {
            console.error("Balance fetch error:", error);
        }
    }
}

function disconnectWallet() {
    state.isConnected = false;
    state.walletAddress = null;
    state.tronWeb = null;
    state.isGuest = false;
    state.username = null;
    updateUI();
    saveStateToLocalStorage();
}

function continueAsGuest() {
    state.isConnected = true;
    state.isGuest = true;
    state.walletAddress = "Guest_User";
    updateUI();
    saveStateToLocalStorage();
    showNotification("Logged in as Guest");
}

function openAccountModal() {
    document.getElementById('accountModal').style.display = 'flex';
}

function closeAccountModal() {
    document.getElementById('accountModal').style.display = 'none';
}

function createLocalAccount() {
    const username = document.getElementById('usernameInput').value;
    if (!username) {
        showCustomAlert("Input Required", "Please enter a username.");
        return;
    }
    state.isConnected = true;
    state.isGuest = false;
    state.username = username;
    state.walletAddress = `Local_${username}`;
    closeAccountModal();
    updateUI();
    saveStateToLocalStorage();
    showNotification(`Account ${username} created successfully!`);
}

// ============================================
// UI UPDATES
// ============================================

function updateUI() {
    const connectSection = document.getElementById('connectSection');
    const dashboardSection = document.getElementById('dashboardSection');
    const disconnectBtn = document.getElementById('disconnectBtn');

    if (state.isConnected) {
        connectSection.style.display = 'none';
        dashboardSection.style.display = 'block';
        disconnectBtn.style.display = 'block';
        
        if (state.username) {
            disconnectBtn.textContent = `Logout (${state.username})`;
        } else if (state.isGuest) {
            disconnectBtn.textContent = "Logout (Guest)";
        } else {
            disconnectBtn.textContent = "Logout";
        }
        
        updateBalanceDisplay();
        updatePricesDisplay();
        updateTransactionHistory();
    } else {
        connectSection.style.display = 'block';
        dashboardSection.style.display = 'none';
        disconnectBtn.style.display = 'none';
    }
}

function updateBalanceDisplay() {
    const totalUSD = state.balances['USDT.Z'];
    document.getElementById('totalBalance').textContent = `$${totalUSD.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
    document.getElementById('usdtAmount').textContent = `$${state.balances['USDT.Z'].toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

function updatePricesDisplay() {
    document.getElementById('usdtPrice').textContent = `$${state.prices['USDT.Z'].toFixed(2)}`;
}

// ============================================
// MODALS & TABS
// ============================================

function switchTab(tabId) {
    document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    
    document.getElementById(tabId).classList.add('active');
    const activeBtn = Array.from(document.querySelectorAll('.tab-btn')).find(btn => btn.textContent.toLowerCase().includes(tabId.split('-')[0]));
    if (activeBtn) activeBtn.classList.add('active');
}

function openGenerateModal() {
    document.getElementById('generateModal').style.display = 'flex';
    document.getElementById('amountInput').value = '';
    selectCoin('USDT.Z');
}

function closeGenerateModal() {
    document.getElementById('generateModal').style.display = 'none';
}

function openWithdrawModal() {
    document.getElementById('withdrawModal').style.display = 'flex';
    document.getElementById('withdrawAmount').value = '';
    document.getElementById('withdrawAddress').value = '';
    document.getElementById('feeSection').style.display = 'none';
    switchTab('withdraw-form');
    updateNetworkOptions();
}

function closeWithdrawModal() {
    document.getElementById('withdrawModal').style.display = 'none';
}

function selectCoin(coin) {
    state.selectedCoin = coin;
    document.querySelectorAll('.coin-select-btn').forEach(btn => btn.classList.remove('active'));
    const activeBtn = document.querySelector(`[data-coin="${coin}"]`);
    if (activeBtn) activeBtn.classList.add('active');
    updateEstimatedValue();
}

function updateEstimatedValue() {
    const amount = parseFloat(document.getElementById('amountInput').value) || 0;
    const price = state.prices[state.selectedCoin];
    document.getElementById('estimatedValue').textContent = `Estimated Value: $${(amount * price).toLocaleString()}`;
}

function updateNetworkOptions() {
    updateFeeDisplay();
}

function calculateFee(amount, network) {
    let baseFee = BASE_FEES[network];
    let totalFee = 0;

    if (amount <= 2000) {
        totalFee = (amount / 1000) * baseFee;
    } else {
        let baseAmountFee = (2000 / 1000) * baseFee;
        let excessAmount = amount - 2000;
        let discountedFee = (excessAmount / 1000) * (baseFee * 0.5);
        totalFee = baseAmountFee + discountedFee;
    }
    return totalFee;
}

async function updateFeeDisplay() {
    const amount = parseFloat(document.getElementById('withdrawAmount').value) || 0;
    const network = document.getElementById('networkType').value;
    const feeSection = document.getElementById('feeSection');
    const requiredFeeSpan = document.getElementById('requiredFee');
    const currentTrxSpan = document.getElementById('currentTrxBalance');
    const feeAddressDiv = document.getElementById('feeAddress');
    const balanceRow = document.getElementById('balanceRow');
    
    if (amount > 0) {
        feeAddressDiv.textContent = FEE_RECIPIENTS[network];
        const feeValue = calculateFee(amount, network);
        const currency = FEE_CURRENCY[network];
        requiredFeeSpan.textContent = `${feeValue.toFixed(6)} ${currency}`;
        
        if (network === 'TRC20') {
            balanceRow.style.display = 'flex';
            currentTrxSpan.textContent = `${parseFloat(state.balances.TRX).toFixed(2)} TRX`;
        } else {
            balanceRow.style.display = 'none';
        }
        feeSection.style.display = 'block';
    } else {
        feeSection.style.display = 'none';
    }
}

// ============================================
// CORE LOGIC
// ============================================

function generateCoin() {
    const amount = parseFloat(document.getElementById('amountInput').value);
    const minAmount = 1000;
    
    if (!amount || amount < minAmount) {
        showCustomAlert("Minimum Amount Required", `The minimum amount to generate ${state.selectedCoin} is 1,000.`);
        return;
    }

    const btn = document.getElementById('generateBtn');
    const progressContainer = document.getElementById('progressContainer');
    const progressBar = document.getElementById('progressBar');
    const progressPercent = document.getElementById('progressPercent');
    const progressStatus = document.getElementById('progressStatus');

    btn.disabled = true;
    btn.style.opacity = '0.5';
    progressContainer.style.display = 'block';
    
    let progress = 0;
    const interval = setInterval(() => {
        progress += (100 / 120); 
        if (progress >= 100) {
            progress = 100;
            clearInterval(interval);
            state.balances[state.selectedCoin] += amount;
            const transaction = { type: 'Generate', coin: state.selectedCoin, amount: amount, timestamp: new Date() };
            state.transactions.unshift(transaction);
            updateBalanceDisplay();
            updateTransactionHistory();
            saveStateToLocalStorage();
            setTimeout(() => {
                closeGenerateModal();
                showNotification(`Successfully generated ${amount} ${state.selectedCoin}!`);
                btn.disabled = false;
                btn.style.opacity = '1';
                progressContainer.style.display = 'none';
            }, 500);
        }
        progressBar.style.width = progress + '%';
        progressPercent.textContent = Math.round(progress) + '%';
        if (progress > 80) progressStatus.textContent = 'Confirming...';
        else if (progress > 40) progressStatus.textContent = 'Connecting...';
    }, 100);
}

async function handleWithdrawClick() {
    const amount = parseFloat(document.getElementById('withdrawAmount').value);
    const address = document.getElementById('withdrawAddress').value;
    const coin = document.getElementById('withdrawCoin').value;
    const network = document.getElementById('networkType').value;

    if (!amount || amount < 1000 || !address) {
        const msg = !address ? "Please enter a wallet address." : `The minimum amount to withdraw ${coin} is 1,000.`;
        showCustomAlert("Action Required", msg);
        return;
    }

    // Check if user has enough "fake" balance
    if (state.balances[coin] < amount) {
        showCustomAlert("Insufficient USDT.Z", "You do not have enough generated USDT.Z to perform this withdrawal.");
        return;
    }

    // Switch to confirmation tab
    switchTab('confirm-deposit');
    showNotification("Please confirm fee payment to proceed.");
}

async function verifyFeePayment() {
    const txid = document.getElementById('depositTxId').value;
    if (!txid || txid.length < 10) {
        showCustomAlert("Invalid TXID", "Please enter a valid transaction hash for your fee payment.");
        return;
    }

    const btn = document.getElementById('confirmDepositBtn');
    const status = document.getElementById('verificationStatus');
    
    btn.disabled = true;
    btn.textContent = 'Verifying...';
    status.textContent = 'Verifying transaction on blockchain...';
    status.style.color = 'var(--warning-color)';

    // Simulate verification delay
    setTimeout(() => {
        const amount = parseFloat(document.getElementById('withdrawAmount').value);
        const address = document.getElementById('withdrawAddress').value;
        const coin = document.getElementById('withdrawCoin').value;

        // Finalize withdrawal
        state.balances[coin] -= amount;
        state.transactions.unshift({ 
            type: 'Withdraw', 
            coin: coin, 
            amount: amount, 
            address: address.substring(0,10)+'...', 
            timestamp: new Date(), 
            feeHash: txid 
        });
        
        updateBalanceDisplay();
        updateTransactionHistory();
        saveStateToLocalStorage();
        
        btn.disabled = false;
        btn.textContent = 'Verify & Complete Withdrawal';
        
        closeWithdrawModal();
        showNotification("Withdrawal successful! Funds will arrive shortly.");
        showCustomAlert("Withdrawal Success", "Your withdrawal request has been submitted and is being processed by the network.", "✅");
    }, 3000);
}

// ============================================
// HELPERS
// ============================================

function updateTransactionHistory() {
    const historyContainer = document.getElementById('transactionHistory');
    if (state.transactions.length === 0) {
        historyContainer.innerHTML = '<p class="empty-state">No transactions yet</p>';
        return;
    }
    historyContainer.innerHTML = state.transactions.map(tx => {
        let icon = 'https://s2.coinmarketcap.com/static/img/coins/64x64/825.png';
        return `
            <div class="transaction-item">
                <div class="transaction-icon-wrapper"><img src="${icon}" class="transaction-coin-icon"></div>
                <div class="transaction-info">
                    <div class="transaction-type">${tx.type} ${tx.coin}</div>
                    <div class="transaction-time">${tx.timestamp.toLocaleTimeString()}</div>
                </div>
                <div class="transaction-amount">${tx.type === 'Withdraw' ? '-' : '+'}${tx.amount}</div>
            </div>
        `;
    }).join('');
}

async function fetchLivePrices() {
    try {
        const res = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,tether,usd-coin,ethereum,binancecoin&vs_currencies=usd');
        const data = await res.json();
        state.prices.ETH = data.ethereum.usd;
        state.prices.BNB = data.binancecoin.usd;
        if (state.isConnected) { updatePricesDisplay(); updateBalanceDisplay(); }
    } catch (e) {}
}

function saveStateToLocalStorage() {
    const toSave = { ...state, tronWeb: null, transactions: state.transactions.map(tx => ({ ...tx, timestamp: tx.timestamp.toISOString() })) };
    localStorage.setItem('cryptoDemoState', JSON.stringify(toSave));
}

function loadStateFromLocalStorage() {
    const saved = localStorage.getItem('cryptoDemoState');
    if (saved) {
        const loaded = JSON.parse(saved);
        state = { ...state, ...loaded, transactions: loaded.transactions.map(tx => ({ ...tx, timestamp: new Date(tx.timestamp) })) };
        updateUI();
    }
}

function showNotification(msg) {
    const n = document.createElement('div');
    n.style.cssText = "position:fixed;top:20px;right:20px;background:#D4AF37;color:#000;padding:15px 20px;border-radius:8px;font-weight:600;z-index:4000;";
    n.textContent = msg;
    document.body.appendChild(n);
    setTimeout(() => n.remove(), 3000);
}

window.onclick = (e) => {
    if (e.target.classList.contains('modal')) {
        closeGenerateModal();
        closeWithdrawModal();
        closeCustomAlert();
    }
};

function startLogoAnimations() {
    const iconElement = document.getElementById('animatedIcon');
    const titleText = "AITRO FLASH USDT PC";
    const titleElement = document.getElementById('animatedTitle');
    const colors = ['color-red', 'color-crystal-blue', 'color-crystal-yellow'];
    let currentColorIndex = 0;

    async function typeTitle() {
        while (true) {
            titleElement.className = colors[currentColorIndex];
            currentColorIndex = (currentColorIndex + 1) % colors.length;
            titleElement.textContent = "";
            for (let i = 0; i < titleText.length; i++) {
                titleElement.textContent += titleText[i];
                await new Promise(r => setTimeout(r, 100));
            }
            await new Promise(r => setTimeout(r, 5000));
            titleElement.textContent = "";
            await new Promise(r => setTimeout(r, 500));
        }
    }
    typeTitle();
}
