const { app, BrowserWindow, Menu, Tray, nativeImage, Notification, ipcMain } = require('electron')
const path = require('path')

let mainWindow
let tray = null

const createWindow = () => {
    mainWindow = new BrowserWindow({
        width: 1000,
        height: 700,
        minWidth: 800,
        minHeight: 600,
        backgroundColor: '#1a1a2e',
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false,
            enableRemoteModule: true
        },
        icon: path.join(__dirname, 'assets', 'icon.png'),
        show: false
    })

    mainWindow.loadFile('index.html')

    // 窗口准备好后显示
    mainWindow.once('ready-to-show', () => {
        mainWindow.show()
    })

    // 创建应用菜单
    createMenu()

    // 创建系统托盘
    createTray()

    // 处理窗口关闭
    mainWindow.on('close', (event) => {
        if (!app.isQuitting) {
            event.preventDefault()
            mainWindow.hide()
        }
    })
}

const createMenu = () => {
    const template = [
        {
            label: '文件',
            submenu: [
                {
                    label: '新建任务',
                    accelerator: 'CmdOrCtrl+N',
                    click: () => {
                        mainWindow.webContents.send('menu-new-task')
                    }
                },
                { type: 'separator' },
                {
                    label: '退出',
                    accelerator: process.platform === 'darwin' ? 'Cmd+Q' : 'Ctrl+Q',
                    click: () => {
                        app.isQuitting = true
                        app.quit()
                    }
                }
            ]
        },
        {
            label: '编辑',
            submenu: [
                { role: 'undo', label: '撤销' },
                { role: 'redo', label: '重做' },
                { type: 'separator' },
                { role: 'cut', label: '剪切' },
                { role: 'copy', label: '复制' },
                { role: 'paste', label: '粘贴' }
            ]
        },
        {
            label: '视图',
            submenu: [
                { role: 'reload', label: '重新加载' },
                { role: 'forceReload', label: '强制重新加载' },
                { role: 'toggleDevTools', label: '切换开发者工具' },
                { type: 'separator' },
                { role: 'resetZoom', label: '实际大小' },
                { role: 'zoomIn', label: '放大' },
                { role: 'zoomOut', label: '缩小' },
                { type: 'separator' },
                { role: 'togglefullscreen', label: '切换全屏' }
            ]
        }
    ]

    const menu = Menu.buildFromTemplate(template)
    Menu.setApplicationMenu(menu)
}

const createTray = () => {
    // 创建一个简单的托盘图标（使用文字图标）
    const icon = nativeImage.createEmpty()
    tray = new Tray(icon)
    
    const contextMenu = Menu.buildFromTemplate([
        {
            label: '显示窗口',
            click: () => {
                mainWindow.show()
            }
        },
        {
            label: '退出',
            click: () => {
                app.isQuitting = true
                app.quit()
            }
        }
    ])
    
    tray.setToolTip('待办事项 + 番茄钟')
    tray.setContextMenu(contextMenu)
    
    tray.on('click', () => {
        mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show()
    })
}

// IPC 通信处理
ipcMain.handle('show-notification', (event, options) => {
    if (Notification.isSupported()) {
        new Notification({
            title: options.title || '通知',
            body: options.body || '',
            silent: false
        }).show()
    }
})

app.whenReady().then(() => {
    createWindow()

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow()
        } else {
            mainWindow.show()
        }
    })
})

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit()
    }
})

app.on('before-quit', () => {
    app.isQuitting = true
})