const { ipcRenderer } = require('electron')
const fs = require('fs')
const path = require('path')

// 数据存储路径
const dataPath = path.join(__dirname, 'data.json')

// 应用状态
let tasks = []
let timerInterval = null
let currentTime = 25 * 60 // 25分钟，单位：秒
let isRunning = false
let isPaused = false
let todayPomodoros = 0
let currentPreset = 25

// DOM 元素
const elements = {
    addTaskBtn: document.getElementById('addTaskBtn'),
    addTaskForm: document.getElementById('addTaskForm'),
    taskInput: document.getElementById('taskInput'),
    saveTaskBtn: document.getElementById('saveTaskBtn'),
    cancelTaskBtn: document.getElementById('cancelTaskBtn'),
    taskList: document.getElementById('taskList'),
    totalTasks: document.getElementById('totalTasks'),
    completedTasks: document.getElementById('completedTasks'),
    timerTime: document.getElementById('timerTime'),
    timerLabel: document.getElementById('timerLabel'),
    timerProgress: document.getElementById('timerProgress'),
    startBtn: document.getElementById('startBtn'),
    pauseBtn: document.getElementById('pauseBtn'),
    resetBtn: document.getElementById('resetBtn'),
    presetButtons: document.querySelectorAll('.preset-btn'),
    todayPomodoros: document.getElementById('todayPomodoros')
}

// 初始化
function init() {
    loadData()
    renderTasks()
    updateStats()
    updateTimerDisplay()
    setupEventListeners()
    updatePresetButtons()
}

// 设置事件监听器
function setupEventListeners() {
    // 任务相关
    elements.addTaskBtn.addEventListener('click', showAddTaskForm)
    elements.saveTaskBtn.addEventListener('click', saveTask)
    elements.cancelTaskBtn.addEventListener('click', hideAddTaskForm)
    elements.taskInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') saveTask()
        if (e.key === 'Escape') hideAddTaskForm()
    })

    // 番茄钟相关
    elements.startBtn.addEventListener('click', startTimer)
    elements.pauseBtn.addEventListener('click', pauseTimer)
    elements.resetBtn.addEventListener('click', resetTimer)

    // 预设时间按钮
    elements.presetButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            if (!isRunning) {
                const minutes = parseInt(btn.dataset.minutes)
                setPreset(minutes)
            }
        })
    })

    // 监听菜单事件
    ipcRenderer.on('menu-new-task', () => {
        showAddTaskForm()
        elements.taskInput.focus()
    })
}

// 任务管理功能
function showAddTaskForm() {
    elements.addTaskForm.style.display = 'block'
    elements.taskInput.focus()
    elements.addTaskBtn.style.display = 'none'
}

function hideAddTaskForm() {
    elements.addTaskForm.style.display = 'none'
    elements.taskInput.value = ''
    elements.addTaskBtn.style.display = 'block'
}

function saveTask() {
    const text = elements.taskInput.value.trim()
    if (text) {
        const task = {
            id: Date.now(),
            text: text,
            completed: false,
            createdAt: new Date().toISOString()
        }
        tasks.push(task)
        saveData()
        renderTasks()
        updateStats()
        hideAddTaskForm()
    }
}

function toggleTask(id) {
    const task = tasks.find(t => t.id === id)
    if (task) {
        task.completed = !task.completed
        saveData()
        renderTasks()
        updateStats()
    }
}

function deleteTask(id) {
    tasks = tasks.filter(t => t.id !== id)
    saveData()
    renderTasks()
    updateStats()
}

function renderTasks() {
    if (tasks.length === 0) {
        elements.taskList.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">📝</div>
                <p>还没有任务，添加一个开始吧！</p>
            </div>
        `
        return
    }

    elements.taskList.innerHTML = tasks.map(task => `
        <div class="task-item ${task.completed ? 'completed' : ''}">
            <input 
                type="checkbox" 
                class="task-checkbox" 
                ${task.completed ? 'checked' : ''}
                onchange="toggleTask(${task.id})"
            />
            <span class="task-text">${escapeHtml(task.text)}</span>
            <div class="task-actions">
                <button class="btn btn-danger task-btn" onclick="deleteTask(${task.id})">
                    删除
                </button>
            </div>
        </div>
    `).join('')
}

function updateStats() {
    elements.totalTasks.textContent = tasks.length
    elements.completedTasks.textContent = tasks.filter(t => t.completed).length
}

// 番茄钟功能
function setPreset(minutes) {
    if (isRunning) return
    
    currentPreset = minutes
    currentTime = minutes * 60
    updateTimerDisplay()
    updatePresetButtons()
}

function updatePresetButtons() {
    elements.presetButtons.forEach(btn => {
        const minutes = parseInt(btn.dataset.minutes)
        btn.classList.toggle('active', minutes === currentPreset)
    })
}

function startTimer() {
    if (isRunning && !isPaused) return

    if (isPaused) {
        isPaused = false
    } else {
        isRunning = true
    }

    elements.startBtn.disabled = true
    elements.pauseBtn.disabled = false
    elements.timerLabel.textContent = '专注中...'

    timerInterval = setInterval(() => {
        currentTime--
        updateTimerDisplay()

        if (currentTime <= 0) {
            completePomodoro()
        }
    }, 1000)
}

function pauseTimer() {
    if (!isRunning) return

    clearInterval(timerInterval)
    isPaused = true
    elements.startBtn.disabled = false
    elements.pauseBtn.disabled = true
    elements.timerLabel.textContent = '已暂停'
}

function resetTimer() {
    clearInterval(timerInterval)
    isRunning = false
    isPaused = false
    currentTime = currentPreset * 60
    updateTimerDisplay()
    elements.startBtn.disabled = false
    elements.pauseBtn.disabled = true
    elements.timerLabel.textContent = '专注时间'
}

function completePomodoro() {
    clearInterval(timerInterval)
    isRunning = false
    isPaused = false
    todayPomodoros++
    
    updateTimerDisplay()
    elements.startBtn.disabled = false
    elements.pauseBtn.disabled = true
    elements.timerLabel.textContent = '完成！'

    // 显示通知
    if (Notification.isSupported()) {
        new Notification({
            title: '🍅 番茄钟完成！',
            body: '休息一下吧！',
            silent: false
        }).show()
    }

    // 也可以使用 Electron 的 IPC 通知主进程
    ipcRenderer.invoke('show-notification', {
        title: '🍅 番茄钟完成！',
        body: '休息一下吧！'
    })

    saveData()
    updatePomodoroStats()

    // 3秒后自动重置
    setTimeout(() => {
        resetTimer()
    }, 3000)
}

function updateTimerDisplay() {
    const minutes = Math.floor(currentTime / 60)
    const seconds = currentTime % 60
    elements.timerTime.textContent = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`

    // 更新进度条
    const totalTime = currentPreset * 60
    const remaining = currentTime
    const progress = (remaining / totalTime) * 565.48
    elements.timerProgress.style.strokeDashoffset = 565.48 - progress
}

function updatePomodoroStats() {
    elements.todayPomodoros.textContent = todayPomodoros
}

// 数据持久化
function saveData() {
    const data = {
        tasks: tasks,
        todayPomodoros: todayPomodoros,
        lastUpdate: new Date().toISOString()
    }
    
    try {
        fs.writeFileSync(dataPath, JSON.stringify(data, null, 2), 'utf8')
    } catch (error) {
        console.error('保存数据失败:', error)
    }
}

function loadData() {
    try {
        if (fs.existsSync(dataPath)) {
            const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'))
            tasks = data.tasks || []
            todayPomodoros = data.todayPomodoros || 0
            
            // 检查是否是同一天，如果不是则重置今日番茄钟数
            const lastUpdate = data.lastUpdate ? new Date(data.lastUpdate) : null
            const today = new Date()
            if (lastUpdate && (
                lastUpdate.getDate() !== today.getDate() ||
                lastUpdate.getMonth() !== today.getMonth() ||
                lastUpdate.getFullYear() !== today.getFullYear()
            )) {
                todayPomodoros = 0
            }
        }
    } catch (error) {
        console.error('加载数据失败:', error)
        tasks = []
        todayPomodoros = 0
    }
}

// 工具函数
function escapeHtml(text) {
    const div = document.createElement('div')
    div.textContent = text
    return div.innerHTML
}

// 全局函数（供 HTML 中的 onclick 使用）
window.toggleTask = toggleTask
window.deleteTask = deleteTask

// 应用启动
init()
