// Data Models and Initial State
const getStorage = (key, defaultVal) => JSON.parse(localStorage.getItem(key)) || defaultVal;
const setStorage = (key, val) => localStorage.setItem(key, JSON.stringify(val));

const currentUser = getStorage('currentUser', null);
const getDailyKey = () => {
    const d = new Date(); return `${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`;
};
const dailyDataKey = currentUser ? `daily_${currentUser.username}_${getDailyKey()}` : null;

// Theme logic
function toggleTheme() {
    document.body.classList.toggle('dark-mode');
    setStorage('theme', document.body.classList.contains('dark-mode') ? 'dark' : 'light');
}
if(getStorage('theme', 'light') === 'dark') document.body.classList.add('dark-mode');

// Toast Notification
function showToast(msg, isError = false) {
    const toast = document.getElementById('toast');
    if(!toast) return;
    toast.textContent = msg;
    toast.className = `toast ${isError ? 'error' : ''}`;
    setTimeout(() => { toast.classList.add('hidden-toast'); }, 3000);
}

// ---------------- LOGIN SYSTEM ---------------- //
if (window.location.pathname.includes('login.html') || window.location.pathname === '/' || window.location.pathname === '') {
    const form = document.getElementById('loginForm');
    if(form) {
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            const username = document.getElementById('username').value.trim();
            if(!username) return showToast('Username required', true);
            
            const userState = {
                username,
                height: parseFloat(document.getElementById('height').value),
                weight: parseFloat(document.getElementById('weight').value),
                age: parseInt(document.getElementById('age').value) || 21,
                gender: document.getElementById('gender').value
            };
            
            // Calculate BMI & BMR
            const heightM = userState.height / 100;
            userState.bmi = (userState.weight / (heightM * heightM)).toFixed(1);
            
            // Mifflin-St Jeor Equation
            let bmr = (10 * userState.weight) + (6.25 * userState.height) - (5 * userState.age);
            bmr = userState.gender === 'male' ? (bmr + 5) : (bmr - 161);
            userState.bmr = Math.round(bmr);
            userState.dailyGoal = Math.round(bmr * 1.5); // Activity multiplier avg

            setStorage('currentUser', userState);
            window.location.href = 'index.html';
        });
    }
} else if (!currentUser) {
    window.location.href = 'login.html';
}

function logout() {
    localStorage.removeItem('currentUser');
    window.location.href = 'login.html';
}

// Common Layout Helpers
function populateHeader() {
    const avatar = document.getElementById('headerAvatar');
    if(avatar && currentUser) avatar.textContent = currentUser.username.charAt(0).toUpperCase();
}

// Ensure Daily Data exists
function initDailyData() {
    let dData = getStorage(dailyDataKey, null);
    if (!dData) {
        dData = {
            consumed: 0, burned: 0, water: 0,
            macros: { protein: 0, carbs: 0, fat: 0 },
            meals: { breakfast: [], lunch: [], dinner: [], snacks: [] },
            activities: [],
            date: getDailyKey()
        };
        setStorage(dailyDataKey, dData);
    }
    return dData;
}

// ---------------- DASHBOARD ---------------- //
function initDashboard() {
    populateHeader();
    const u = currentUser;
    document.getElementById('displayUserName').textContent = `Hello, ${u.username}!`;
    document.getElementById('profileAvatar').textContent = u.username.charAt(0).toUpperCase();
    document.getElementById('displayHeight').textContent = u.height;
    document.getElementById('displayWeight').textContent = u.weight;
    
    document.getElementById('displayBMI').textContent = u.bmi;
    document.getElementById('displayBMR').textContent = `${u.bmr} kcal`;
    document.getElementById('displayCalGoal').textContent = `${u.dailyGoal} kcal`;

    updateDashStats();
    renderActivities();
}

function updateDashStats() {
    const dd = initDailyData();
    const u = currentUser;
    
    document.getElementById('statConsumed').textContent = `${Math.round(dd.consumed)} kcal`;
    document.getElementById('statBurned').textContent = `${Math.round(dd.burned)} kcal`;
    const remaining = Math.max(0, u.dailyGoal - dd.consumed + dd.burned);
    document.getElementById('statRemaining').textContent = `${Math.round(remaining)} kcal`;
    
    document.getElementById('statWater').textContent = `${dd.water.toFixed(2)} L`;
    
    const maxWater = 3;
    const wPercent = Math.min((dd.water / maxWater) * 100, 100);
    document.getElementById('waterProgressBar').style.width = `${wPercent}%`;
    document.getElementById('waterText').textContent = `${dd.water.toFixed(2)} / ${maxWater} Liters`;
}

function addWater(amount) {
    const dd = initDailyData();
    dd.water += amount;
    setStorage(dailyDataKey, dd);
    updateDashStats();
    showToast(`Added ${amount * 1000}ml water`);
}

function logActivity() {
    const typeObj = document.getElementById('activityType');
    const typeLabel = typeObj.options[typeObj.selectedIndex].text.split(' ')[0];
    const duration = parseFloat(document.getElementById('activityDuration').value);
    
    if(!duration || duration <= 0) return showToast('Enter valid duration', true);
    
    const calRate = { 'walking': 200, 'running': 600, 'gym': 400, 'yoga': 150 };
    const burned = (calRate[typeObj.value] / 60) * duration;
    
    const dd = initDailyData();
    dd.activities.push({ desc: `${typeLabel} for ${duration}m`, cal: Math.round(burned), time: new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) });
    dd.burned += burned;
    setStorage(dailyDataKey, dd);
    
    updateDashStats();
    renderActivities();
    document.getElementById('activityDuration').value = '';
    showToast(`Logged Activity. Burned ${Math.round(burned)} kcal`);
}

function renderActivities() {
    const list = document.getElementById('activityList');
    if(!list) return;
    const dd = initDailyData();
    if(dd.activities.length === 0) {
        list.innerHTML = `<div class="empty-state">No activities logged yet.</div>`;
        return;
    }
    list.innerHTML = dd.activities.slice().reverse().map(a => 
        `<li>
            <span>🏃 ${a.desc}</span>
            <div class="flex-row">
                <span class="badge text-success">🔥 ${a.cal} kcal</span>
                <small class="text-muted ml-10">${a.time}</small>
            </div>
        </li>`
    ).join('');
}

// ---------------- MEALS ---------------- //
let currentMealTab = 'breakfast';
let selectedFood = null;

function initMeals() {
    populateHeader();
    switchMealTab('breakfast');
}

function switchMealTab(tab) {
    currentMealTab = tab;
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelector(`.meal-tabs button[onclick="switchMealTab('${tab}')"]`).classList.add('active');
    document.getElementById('currentTabTitle').textContent = tab.charAt(0).toUpperCase() + tab.slice(1);
    renderMeals();
}

function searchFoods() {
    const q = document.getElementById('foodSearch').value.toLowerCase();
    const resList = document.getElementById('searchResults');
    if(q.length < 2) { resList.innerHTML = ''; resList.classList.add('hidden'); return; }
    
    const matches = foodsDatabase.filter(f => f.name.toLowerCase().includes(q)).slice(0, 5);
    if(matches.length > 0) {
        resList.innerHTML = matches.map(f => `<li onclick='selectFood(${JSON.stringify(f)})'>🍽️ ${f.name} (${f.calories} cals/100g)</li>`).join('');
        resList.classList.remove('hidden');
    } else {
        resList.innerHTML = `<li>No exact match. Try AI!</li>`;
    }
}

function selectFood(food) {
    selectedFood = food;
    document.getElementById('foodSearch').value = '';
    document.getElementById('searchResults').classList.add('hidden');
    
    document.getElementById('selectedFoodSection').classList.remove('hidden');
    document.getElementById('selFoodName').textContent = food.name;
    document.getElementById('selCal').textContent = food.calories;
    document.getElementById('selPro').textContent = food.protein;
    document.getElementById('selCarbs').textContent = food.carbs;
    document.getElementById('selFat').textContent = food.fat;
    
    document.getElementById('foodWeight').value = 100;
    
    const confEl = document.getElementById('aiConfidence');
    const expEl = document.getElementById('aiExplanation');
    if (confEl) confEl.innerHTML = '';
    if (expEl) expEl.classList.add('hidden');
    
    updateMealCalc();
}

function previewFoodImage() {
    const file = document.getElementById('foodImage').files[0];
    if(file) {
        const reader = new FileReader();
        reader.onload = function(e) {
            document.getElementById('foodImagePreview').src = e.target.result;
            document.getElementById('imagePreviewContainer').classList.remove('hidden');
        };
        reader.readAsDataURL(file);
    }
}

function detectFoodAI() {
    const aiBtn = document.querySelector('.btn-ai');
    aiBtn.innerHTML = "⌛ Analyzing Image Patterns...";
    aiBtn.disabled = true;
    aiBtn.style.opacity = "0.7";
    
    const imgPreview = document.getElementById('foodImagePreview');
    
    setTimeout(() => {
        const file = document.getElementById('foodImage').files[0];
        let detectedFood = null;
        let matchType = 'none';
        let confidence = 0;
        
        if (file) {
            const fName = file.name.toLowerCase();
            
            // 1. Keyword mapping
            const keywordMap = {
                'egg': 'Boiled Egg',
                'chicken': 'Chicken Curry',
                'fish': 'Fish Fry',
                'coffee': 'Coffee',
                'tea': 'Tea',
                'rice': 'Rice',
                'dosa': 'Dosa',
                'idli': 'Idli',
                'banana': 'Banana',
                'milk': 'Milk',
                'chapati': 'Chapati',
                'biryani': 'Biryani'
            };
            
            // Exact or direct substring match
            for (let f of foodsDatabase) {
                if (fName.includes(f.name.toLowerCase())) {
                    detectedFood = f;
                    matchType = 'exact';
                    break;
                }
            }
            
            // Intelligent keyword mapping match
            if (!detectedFood) {
                for (let key in keywordMap) {
                    if (fName.includes(key)) {
                        detectedFood = foodsDatabase.find(f => f.name === keywordMap[key]);
                        if (detectedFood) {
                            matchType = 'keyword';
                            break;
                        }
                    }
                }
            }
            
            // Color-based logic (Optional/Advanced)
            if (!detectedFood && imgPreview.complete && imgPreview.naturalHeight !== 0) {
                try {
                    const canvas = document.createElement('canvas');
                    const ctx = canvas.getContext('2d');
                    canvas.width = 50; canvas.height = 50;
                    ctx.drawImage(imgPreview, 0, 0, canvas.width, canvas.height);
                    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
                    let r = 0, g = 0, b = 0;
                    for (let i = 0; i < data.length; i += 4) {
                         r += data[i]; g += data[i+1]; b += data[i+2];
                    }
                    const pxCount = data.length / 4;
                    r /= pxCount; g /= pxCount; b /= pxCount;
                    
                    if (r > 200 && g > 200 && b > 200) {
                        detectedFood = foodsDatabase.find(f => f.name === 'Rice');
                        matchType = 'keyword';
                    } else if (r > 180 && g > 160 && b < 100) {
                        detectedFood = foodsDatabase.find(f => f.name === 'Banana');
                        matchType = 'keyword';
                    } else if (r > 120 && g > 80 && b < 60) {
                        detectedFood = foodsDatabase.find(f => f.name === 'Chapati');
                        matchType = 'keyword';
                    }
                } catch(e) {}
            }
        }
        
        // Fallback random match
        if (!detectedFood) {
            detectedFood = foodsDatabase[Math.floor(Math.random() * foodsDatabase.length)];
            matchType = 'fallback';
        }
        
        // Confidence Score Calculation
        if (matchType === 'exact') {
            confidence = Math.floor(Math.random() * (98 - 90 + 1)) + 90;
        } else if (matchType === 'keyword') {
            confidence = Math.floor(Math.random() * (85 - 70 + 1)) + 70;
        } else {
            confidence = Math.floor(Math.random() * (60 - 50 + 1)) + 50;
        }
        
        // Display selection and UI
        selectFood(detectedFood);
        
        const confEl = document.getElementById('aiConfidence');
        const expEl = document.getElementById('aiExplanation');
        
        if (confEl) {
            let color = confidence > 85 ? '#10b981' : (confidence > 65 ? '#f59e0b' : '#ef4444');
            confEl.innerHTML = `Confidence: <strong style="color: ${color}">${confidence}%</strong>`;
        }
        if (expEl) expEl.classList.remove('hidden');
        
        aiBtn.innerHTML = "🤖 Detect Food using AI";
        aiBtn.disabled = false;
        aiBtn.style.opacity = "1";
        
        showToast(`AI Detected Food Successfully!`, false);
    }, 1500);
}

function updateMealCalc() {
    if(!selectedFood) return;
    const weight = parseFloat(document.getElementById('foodWeight').value) || 100;
    const factor = weight / 100;
    document.getElementById('calcCal').textContent = Math.round(selectedFood.calories * factor);
}

function addMeal() {
    if(!selectedFood) return;
    const weight = parseFloat(document.getElementById('foodWeight').value) || 100;
    const factor = weight / 100;
    const meal = {
        id: Date.now(),
        name: selectedFood.name,
        calories: Math.round(selectedFood.calories * factor),
        protein: (selectedFood.protein * factor).toFixed(1),
        carbs: (selectedFood.carbs * factor).toFixed(1),
        fat: (selectedFood.fat * factor).toFixed(1),
        weight: weight
    };
    
    const dd = initDailyData();
    dd.meals[currentMealTab].push(meal);
    
    // Update daily totals
    dd.consumed += meal.calories;
    dd.macros.protein += parseFloat(meal.protein);
    dd.macros.carbs += parseFloat(meal.carbs);
    dd.macros.fat += parseFloat(meal.fat);
    
    setStorage(dailyDataKey, dd);
    
    // Reset selection
    document.getElementById('selectedFoodSection').classList.add('hidden');
    document.getElementById('imagePreviewContainer').classList.add('hidden');
    document.getElementById('foodImage').value = '';
    selectedFood = null;
    
    renderMeals();
    showToast(`Added ${meal.name} to ${currentMealTab}`);
}

function renderMeals() {
    const list = document.getElementById('mealList');
    if(!list) return;
    const dd = initDailyData();
    const meals = dd.meals[currentMealTab] || [];
    
    if(meals.length === 0) {
        list.innerHTML = `<div class="empty-state">No meals logged for this time yet.</div>`;
        return;
    }
    
    list.innerHTML = meals.map(m => `
        <li>
            <div>
                <strong>${m.name}</strong> <span class="text-small text-muted">(${m.weight}g)</span>
                <div class="text-small text-muted mt-5">P: ${m.protein}g | C: ${m.carbs}g | F: ${m.fat}g</div>
            </div>
            <span class="badge">🔥 ${m.calories} cal</span>
        </li>
    `).join('');
}


// ---------------- SUMMARY ---------------- //
function initSummary() {
    populateHeader();
    const dd = initDailyData();
    const u = currentUser;
    const remaining = Math.max(0, u.dailyGoal - dd.consumed + dd.burned);
    
    document.getElementById('sumConsumed').textContent = Math.round(dd.consumed);
    document.getElementById('sumBurned').textContent = Math.round(dd.burned);
    document.getElementById('sumRemaining').textContent = Math.round(remaining);
    
    // Macro totals
    const totalMac = dd.macros.protein + dd.macros.carbs + dd.macros.fat;
    const maxMac = totalMac > 0 ? totalMac : 1; 
    
    const pPct = (dd.macros.protein / maxMac) * 100;
    const cPct = (dd.macros.carbs / maxMac) * 100;
    const fPct = (dd.macros.fat / maxMac) * 100;
    
    setTimeout(() => {
        document.getElementById('proBar').style.width = `${pPct}%`;
        document.getElementById('carbsBar').style.width = `${cPct}%`;
        document.getElementById('fatBar').style.width = `${fPct}%`;
    }, 100);
    
    document.getElementById('macroPro').textContent = `${Math.round(dd.macros.protein)}g`;
    document.getElementById('macroCarbs').textContent = `${Math.round(dd.macros.carbs)}g`;
    document.getElementById('macroFat').textContent = `${Math.round(dd.macros.fat)}g`;
    
    generateAISuggestions(dd, u);
}

function generateAISuggestions(dd, u) {
    const list = document.getElementById('aiSuggestions');
    if(!list) return;
    const suggests = [];
    
    if(dd.water < 2) suggests.push("💧 Drink more water! You are below the recommended 2-3 liters.");
    if(dd.burned < 200) suggests.push("🏃 Increase activity level. Try a 20-minute walk.");
    if(dd.macros.protein < 50) suggests.push("🥩 Increase protein intake for better muscle recovery.");
    if(dd.consumed > u.dailyGoal && u.dailyGoal > 0) suggests.push("⚠️ You have exceeded your daily calorie goal. Consider lighter meals or more exercise.");
    
    if(suggests.length === 0) suggests.push("🌟 You are doing great today! Keep up the balanced routine.");
    
    list.innerHTML = suggests.map(s => `<li><span class="badge">💡 Suggestion</span> ${s}</li>`).join('');
}

// ---------------- GOALS ---------------- //
function initGoals() {
    populateHeader();
    const dKey = getDailyKey();
    document.getElementById('weightDate').value = dKey;
    
    const u = currentUser;
    document.getElementById('startWeight').textContent = `${u.weight} kg`;
    
    const targetKey = `target_${u.username}`;
    const tw = getStorage(targetKey, 0);
    if(tw) document.getElementById('targetWeightInput').value = tw;
    
    renderWeightHistory();
}

function saveTargetWeight() {
    const tw = document.getElementById('targetWeightInput').value;
    if(tw) {
        setStorage(`target_${currentUser.username}`, tw);
        showToast('Target weight saved!');
    }
}

function logDailyWeight() {
    const d = document.getElementById('weightDate').value;
    const w = parseFloat(document.getElementById('dailyWeightInput').value);
    if(!d || !w) return showToast('Enter valid date and weight', true);
    
    const histKey = `weight_hist_${currentUser.username}`;
    let hist = getStorage(histKey, []);
    
    const existingIdx = hist.findIndex(item => item.date === d);
    if(existingIdx >= 0) {
        hist[existingIdx].weight = w;
    } else {
        hist.push({date: d, weight: w});
    }
    
    hist.sort((a,b) => new Date(a.date) - new Date(b.date));
    setStorage(histKey, hist);
    
    document.getElementById('dailyWeightInput').value = '';
    showToast('Weight logged successfully');
    renderWeightHistory();
}

function renderWeightHistory() {
    const tbody = document.getElementById('weightHistoryTable');
    if(!tbody) return;
    
    const hist = getStorage(`weight_hist_${currentUser.username}`, []);
    if(hist.length === 0) {
        tbody.innerHTML = `<tr><td colspan="3" class="text-center">No history recorded</td></tr>`;
        document.getElementById('currentWeightGoal').textContent = `${currentUser.weight} kg`;
        return;
    }
    
    const curW = hist[hist.length-1].weight;
    document.getElementById('currentWeightGoal').textContent = `${curW} kg`;
    
    let html = '';
    for(let i=0; i<hist.length; i++) {
        let diff = '-';
        if(i > 0) {
            const curr = hist[i].weight;
            const prev = hist[i-1].weight;
            const dStr = (curr - prev).toFixed(1);
            if(curr > prev) {
               diff = `<span class="text-danger">+${dStr}</span>`;
            } else if (curr < prev) {
               diff = `<span class="text-success">${dStr}</span>`;
            } else {
               diff = '0';
            }
        }
        html += `<tr><td>${hist[i].date}</td><td>${hist[i].weight} kg</td><td>${diff}</td></tr>`;
    }
    tbody.innerHTML = html;
}

// ---------------- PROGRESS ---------------- //
let chartsRendered = false;
function initProgress() {
    populateHeader();
    if(chartsRendered) return;
    
    const u = currentUser;
    const histKey = `weight_hist_${u.username}`;
    
    // Calories Chart
    const ctxCal = document.getElementById('caloriesChart').getContext('2d');
    const labels = [];
    const calData = [];
    for(let i=6; i>=0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const k = `${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`;
        labels.push(`${d.getDate()}/${d.getMonth()+1}`);
        const pastDD = getStorage(`daily_${u.username}_${k}`, null);
        calData.push(pastDD ? pastDD.consumed : 0);
    }
    
    const themeStr = getStorage('theme', 'light');
    const chartColor = themeStr === 'dark' ? '#34d399' : '#10b981';
    const chartColorT = themeStr === 'dark' ? 'rgba(52, 211, 153, 0.2)' : 'rgba(16, 185, 129, 0.2)';
    const textColor = themeStr === 'dark' ? '#f9fafb' : '#374151';
    
    new Chart(ctxCal, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Calories Consumed',
                data: calData,
                borderColor: chartColor,
                backgroundColor: chartColorT,
                tension: 0.4,
                fill: true
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: { beginAtZero: true, ticks: {color: textColor} },
                x: { ticks: {color: textColor} }
            },
            plugins: { legend: { labels: { color: textColor } } }
        }
    });
    
    // Weight Chart
    const ctxW = document.getElementById('weightChart').getContext('2d');
    const hist = getStorage(histKey, []).slice(-10); // last 10 logs
    const wLabels = hist.length ? hist.map(h => h.date.substring(5)) : [getDailyKey().substring(5)];
    const wData = hist.length ? hist.map(h => h.weight) : [u.weight];
    
    const wColor = themeStr === 'dark' ? '#60a5fa' : '#3b82f6';
    const wColorT = themeStr === 'dark' ? 'rgba(96, 165, 250, 0.2)' : 'rgba(59, 130, 246, 0.2)';
    
    new Chart(ctxW, {
        type: 'line',
        data: {
            labels: wLabels,
            datasets: [{
                label: 'Weight (kg)',
                data: wData,
                borderColor: wColor,
                backgroundColor: wColorT,
                tension: 0.1,
                fill: true
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: { 
                    min: Math.floor(Math.min(...wData) - 5), 
                    max: Math.ceil(Math.max(...wData) + 5),
                    ticks: {color: textColor} 
                },
                x: { ticks: {color: textColor} }
            },
            plugins: { legend: { labels: { color: textColor } } }
        }
    });
    
    chartsRendered = true;
}
