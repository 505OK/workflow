// Состояние приложения
let db;
let employees = [];
let attendance = [];

// Инициализация базы данных
const initDB = () => {
    const request = indexedDB.open('WorkFlowDB', 1);

    request.onerror = () => {
        showToast('Ошибка подключения к базе данных', 'error');
    };

    request.onsuccess = (event) => {
        db = event.target.result;
        loadData();
    };

    request.onupgradeneeded = (event) => {
        const db = event.target.result;
        
        if (!db.objectStoreNames.contains('employees')) {
            const store = db.createObjectStore('employees', { keyPath: 'id', autoIncrement: true });
            store.createIndex('name', 'name', { unique: false });
            store.createIndex('department', 'department', { unique: false });
        }
        
        if (!db.objectStoreNames.contains('attendance')) {
            const store = db.createObjectStore('attendance', { keyPath: 'id', autoIncrement: true });
            store.createIndex('employeeId', 'employeeId', { unique: false });
            store.createIndex('date', 'date', { unique: false });
        }
    };
};

// Загрузка данных
const loadData = () => {
    loadEmployees();
    loadAttendance();
    updateDateTime();
};

// Обновление даты и времени
const updateDateTime = () => {
    const now = new Date();
    const options = { 
        weekday: 'long', 
        year: 'numeric', 
        month: 'long', 
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    };
    const dateElement = document.getElementById('currentDateTime');
    if (dateElement) {
        dateElement.textContent = now.toLocaleDateString('ru-RU', options);
    }
};

// Загрузка сотрудников
const loadEmployees = () => {
    if (!db) return;
    
    const transaction = db.transaction(['employees'], 'readonly');
    const store = transaction.objectStore('employees');
    const request = store.getAll();

    request.onsuccess = () => {
        employees = request.result;
        updateKPIs();
        updateEmployeeSelect();
        
        const path = window.location.pathname;
        
        if (path.includes('employees.html')) {
            renderEmployeesPage();
        } else if (path.includes('attendance.html')) {
            renderAttendancePage();
        } else if (path.includes('analytics.html')) {
            renderAnalyticsPage();
        } else {
            renderDashboardEmployees();
            renderActiveEmployees();
            renderRecentAttendance();
        }
    };
};

// Загрузка отметок
const loadAttendance = () => {
    if (!db) return;
    
    const transaction = db.transaction(['attendance'], 'readonly');
    const store = transaction.objectStore('attendance');
    const request = store.getAll();

    request.onsuccess = () => {
        attendance = request.result;
        updateKPIs();
        
        const path = window.location.pathname;
        
        if (path.includes('attendance.html')) {
            renderAttendancePage();
        } else if (path.includes('analytics.html')) {
            renderAnalyticsPage();
        } else {
            renderRecentAttendance();
            renderActiveEmployees();
        }
    };
};

// Обновление KPI
const updateKPIs = () => {
    const totalElement = document.getElementById('totalEmployees');
    const presentElement = document.getElementById('presentToday');
    const onTimeElement = document.getElementById('onTime');
    const lateElement = document.getElementById('lateToday');
    
    if (totalElement) totalElement.textContent = employees.length;
    
    const today = new Date().toISOString().split('T')[0];
    const todayAttendance = attendance.filter(a => a.date === today);
    
    const presentToday = todayAttendance.filter(a => a.checkIn).length;
    if (presentElement) presentElement.textContent = presentToday;
    
    const lateToday = todayAttendance.filter(a => {
        if (!a.checkIn) return false;
        const checkInTime = new Date(a.checkIn);
        return checkInTime.getHours() >= 9 && checkInTime.getMinutes() > 30;
    }).length;
    if (lateElement) lateElement.textContent = lateToday;
    
    const onTime = presentToday - lateToday;
    if (onTimeElement) onTimeElement.textContent = onTime;
};

// Функции для дашборда
const renderDashboardEmployees = () => {
    const tbody = document.getElementById('dashboardEmployeesTable');
    if (!tbody) return;

    const recentEmployees = employees.slice(0, 5);

    if (recentEmployees.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="5" class="empty-state">
                    <i class="fas fa-users-slash"></i>
                    <p>Нет данных о сотрудниках</p>
                <\/td>
            <\/tr>
        `;
        return;
    }

    tbody.innerHTML = recentEmployees.map(emp => {
        const today = new Date().toISOString().split('T')[0];
        const todayAttendance = attendance.find(a => 
            a.employeeId === emp.id && a.date === today
        );

        const status = todayAttendance?.checkIn ? 
            (new Date(todayAttendance.checkIn).getHours() >= 9 ? 'Опоздал' : 'На работе') : 
            'Отсутствует';

        const statusClass = status === 'На работе' ? 'status-present' : 
                           status === 'Опоздал' ? 'status-late' : 'status-absent';

        return `
            <tr>
                <td>${emp.name}<\/td>
                <td>${emp.position || '-'}<\/td>
                <td>${emp.department}<\/td>
                <td><span class="${statusClass}">${status}<\/span><\/td>
                <td>${todayAttendance?.checkIn ? new Date(todayAttendance.checkIn).toLocaleTimeString() : '-'}<\/td>
            <\/tr>
        `;
    }).join('');
};

const renderActiveEmployees = () => {
    const container = document.getElementById('activeEmployees');
    if (!container) return;
    
    const today = new Date().toISOString().split('T')[0];
    
    const activeToday = attendance
        .filter(a => a.date === today && a.checkIn && !a.checkOut)
        .slice(0, 5);

    if (activeToday.length === 0) {
        container.innerHTML = '<p class="empty-state">Нет активных сотрудников</p>';
        return;
    }

    container.innerHTML = activeToday.map(a => {
        const emp = employees.find(e => e.id === a.employeeId);
        if (!emp) return '';
        
        const initials = emp.name.split(' ').map(n => n[0]).join('');
        const checkInTime = new Date(a.checkIn).toLocaleTimeString();

        return `
            <div class="active-employee">
                <div class="active-avatar">${initials}</div>
                <div class="active-info">
                    <div class="active-name">${emp.name}</div>
                    <div class="active-dept">${emp.department}</div>
                </div>
                <div class="active-time">${checkInTime}</div>
            </div>
        `;
    }).join('');
};

const renderRecentAttendance = () => {
    const container = document.getElementById('recentAttendance');
    if (!container) return;
    
    const recent = [...attendance]
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .slice(0, 5);

    if (recent.length === 0) {
        container.innerHTML = '<p class="empty-state">Нет отметок</p>';
        return;
    }

    container.innerHTML = recent.map(a => {
        const emp = employees.find(e => e.id === a.employeeId);
        if (!emp) return '';
        
        const initials = emp.name.split(' ').map(n => n[0]).join('');
        const isLate = a.checkIn && new Date(a.checkIn).getHours() >= 9;
        const time = a.checkIn ? new Date(a.checkIn).toLocaleTimeString() : 
                    a.checkOut ? new Date(a.checkOut).toLocaleTimeString() : '';

        return `
            <div class="recent-item">
                <div class="recent-avatar">${initials}</div>
                <div class="recent-info">
                    <div class="recent-name">${emp.name}</div>
                    <div class="recent-time">${a.checkIn ? 'Приход' : 'Уход'} • ${time}</div>
                </div>
                <div class="recent-status ${isLate ? 'status-late' : 'status-present'}">
                    ${isLate ? 'Опоздал' : 'Вовремя'}
                </div>
            </div>
        `;
    }).join('');
};

// Обновление селекта сотрудников
const updateEmployeeSelect = () => {
    const select = document.getElementById('timeEmployee');
    if (!select) return;
    
    select.innerHTML = '<option value="">Выберите сотрудника</option>' +
        employees.map(emp => 
            `<option value="${emp.id}">${emp.name} (${emp.department})</option>`
        ).join('');
};

// Функции для страницы сотрудников
const renderEmployeesPage = () => {
    const tbody = document.getElementById('employeesTableBody');
    if (!tbody) return;

    const searchTerm = document.getElementById('searchEmployeeInput')?.value.toLowerCase() || '';
    const department = document.getElementById('filterDepartment')?.value || '';
    const sortBy = document.getElementById('sortBy')?.value || 'name';

    let filteredEmployees = [...employees];

    if (searchTerm) {
        filteredEmployees = filteredEmployees.filter(emp => 
            emp.name.toLowerCase().includes(searchTerm) ||
            (emp.position && emp.position.toLowerCase().includes(searchTerm)) ||
            (emp.email && emp.email.toLowerCase().includes(searchTerm))
        );
    }

    if (department) {
        filteredEmployees = filteredEmployees.filter(emp => emp.department === department);
    }

    filteredEmployees.sort((a, b) => {
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        if (sortBy === 'department') return a.department.localeCompare(b.department);
        if (sortBy === 'date') return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
        return 0;
    });

    if (filteredEmployees.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7" class="empty-state">
                    <i class="fas fa-users-slash"></i>
                    <p>Нет данных о сотрудниках</p>
                <\/td>
            <\/tr>
        `;
        return;
    }

    tbody.innerHTML = filteredEmployees.map(emp => {
        const today = new Date().toISOString().split('T')[0];
        const todayAttendance = attendance.find(a => 
            a.employeeId === emp.id && a.date === today
        );

        const status = todayAttendance?.checkIn ? 
            (new Date(todayAttendance.checkIn).getHours() >= 9 ? 'Опоздал' : 'На работе') : 
            'Отсутствует';

        const statusClass = status === 'На работе' ? 'status-present' : 
                           status === 'Опоздал' ? 'status-late' : 'status-absent';

        return `
            <tr>
                <td>${emp.name}<\/td>
                <td>${emp.position || '-'}<\/td>
                <td>${emp.department}<\/td>
                <td>${emp.email || '-'}<\/td>
                <td>${emp.phone || '-'}<\/td>
                <td><span class="${statusClass}">${status}<\/span><\/td>
                <td>
                    <button class="btn-small" onclick="editEmployee(${emp.id})">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn-small btn-danger" onclick="deleteEmployee(${emp.id})">
                        <i class="fas fa-trash"></i>
                    </button>
                <\/td>
            <\/tr>
        `;
    }).join('');
};

// Функция редактирования сотрудника
window.editEmployee = (id) => {
    const employee = employees.find(emp => emp.id === id);
    if (!employee) return;

    const modal = document.getElementById('addEmployeeModal');
    if (!modal) {
        showToast('Модальное окно не найдено', 'error');
        return;
    }

    document.getElementById('empName').value = employee.name;
    document.getElementById('empPosition').value = employee.position || '';
    document.getElementById('empDepartment').value = employee.department;
    document.getElementById('empEmail').value = employee.email || '';
    document.getElementById('empPhone').value = employee.phone || '';

    const modalTitle = document.getElementById('employeeModalTitle');
    const submitBtn = document.getElementById('submitEmployeeBtn');
    const cancelBtn = document.querySelector('#addEmployeeModal .btn-secondary');
    
    if (modalTitle) modalTitle.textContent = 'Редактировать сотрудника';
    if (submitBtn) submitBtn.textContent = 'Сохранить';
    
    document.getElementById('editEmployeeId').value = id;

    const modalActions = document.querySelector('#addEmployeeModal .modal-actions');
    
    if (!document.getElementById('deleteInModalBtn') && modalActions) {
        const deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.id = 'deleteInModalBtn';
        deleteBtn.className = 'btn btn-danger';
        deleteBtn.innerHTML = '<i class="fas fa-trash"></i> Удалить';
        deleteBtn.onclick = () => {
            if (confirm('Вы уверены, что хотите удалить сотрудника?')) {
                deleteEmployee(id);
                closeModal('addEmployeeModal');
            }
        };
        
        modalActions.insertBefore(deleteBtn, cancelBtn);
    }

    modal.style.display = 'flex';
};

// Функция удаления сотрудника
window.deleteEmployee = (id) => {
    if (!confirm('Вы уверены, что хотите удалить сотрудника? Это также удалит все его отметки времени.')) return;

    const transaction = db.transaction(['employees', 'attendance'], 'readwrite');
    
    const employeeStore = transaction.objectStore('employees');
    employeeStore.delete(id);

    const attendanceStore = transaction.objectStore('attendance');
    const index = attendanceStore.index('employeeId');
    const range = IDBKeyRange.only(id);
    
    index.openCursor(range).onsuccess = (event) => {
        const cursor = event.target.result;
        if (cursor) {
            attendanceStore.delete(cursor.primaryKey);
            cursor.continue();
        }
    };

    transaction.oncomplete = () => {
        showToast('Сотрудник удален', 'success');
        loadEmployees();
        loadAttendance();
        closeModal('addEmployeeModal');
        resetAddEmployeeForm();
    };

    transaction.onerror = () => {
        showToast('Ошибка при удалении сотрудника', 'error');
    };
};

// Сброс формы добавления сотрудника
const resetAddEmployeeForm = () => {
    const form = document.getElementById('addEmployeeForm');
    if (form) form.reset();
    
    const modalTitle = document.getElementById('employeeModalTitle');
    const submitBtn = document.getElementById('submitEmployeeBtn');
    
    if (modalTitle) modalTitle.textContent = 'Добавить сотрудника';
    if (submitBtn) submitBtn.textContent = 'Добавить';
    
    const editIdInput = document.getElementById('editEmployeeId');
    if (editIdInput) editIdInput.value = '';
    
    const deleteBtn = document.getElementById('deleteInModalBtn');
    if (deleteBtn) deleteBtn.remove();
};

// Открытие модального окна добавления сотрудника
window.openAddEmployeeModal = () => {
    const modal = document.getElementById('addEmployeeModal');
    if (!modal) {
        showToast('Ошибка: модальное окно не найдено', 'error');
        return;
    }
    resetAddEmployeeForm();
    modal.style.display = 'flex';
};

// ========== ОСНОВНЫЕ ФУНКЦИИ ДЛЯ ОТМЕТКИ ВРЕМЕНИ ==========

// Открытие модального окна отметки прихода
window.openCheckInModal = () => {
    const modal = document.getElementById('timeModal');
    if (!modal) {
        showToast('Ошибка: модальное окно не найдено', 'error');
        return;
    }
    
    if (employees.length === 0) {
        showToast('Сначала добавьте сотрудников', 'warning');
        return;
    }
    
    const titleEl = document.getElementById('timeModalTitle');
    const typeInput = document.getElementById('timeType');
    const submitBtn = document.getElementById('timeSubmitBtn');
    
    if (titleEl) titleEl.textContent = 'Отметить приход';
    if (typeInput) typeInput.value = 'check-in';
    if (submitBtn) submitBtn.textContent = 'Отметить приход';
    
    modal.style.display = 'flex';
    
    // Устанавливаем текущее время
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    
    const timeInput = document.getElementById('timeValue');
    if (timeInput) {
        timeInput.value = `${year}-${month}-${day}T${hours}:${minutes}`;
    }
    
    // Обновляем список сотрудников в селекте
    updateEmployeeSelect();
};

// Открытие модального окна отметки ухода
window.openCheckOutModal = () => {
    const modal = document.getElementById('timeModal');
    if (!modal) {
        showToast('Ошибка: модальное окно не найдено', 'error');
        return;
    }
    
    if (employees.length === 0) {
        showToast('Сначала добавьте сотрудников', 'warning');
        return;
    }
    
    const titleEl = document.getElementById('timeModalTitle');
    const typeInput = document.getElementById('timeType');
    const submitBtn = document.getElementById('timeSubmitBtn');
    
    if (titleEl) titleEl.textContent = 'Отметить уход';
    if (typeInput) typeInput.value = 'check-out';
    if (submitBtn) submitBtn.textContent = 'Отметить уход';
    
    modal.style.display = 'flex';
    
    // Устанавливаем текущее время
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    
    const timeInput = document.getElementById('timeValue');
    if (timeInput) {
        timeInput.value = `${year}-${month}-${day}T${hours}:${minutes}`;
    }
    
    // Обновляем список сотрудников в селекте
    updateEmployeeSelect();
};

// Закрытие модального окна
window.closeModal = (modalId) => {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.style.display = 'none';
        if (modalId === 'addEmployeeModal') {
            resetAddEmployeeForm();
        }
    }
};

// Добавление или обновление сотрудника
document.getElementById('addEmployeeForm')?.addEventListener('submit', (e) => {
    e.preventDefault();

    const employeeData = {
        name: document.getElementById('empName').value,
        position: document.getElementById('empPosition').value,
        department: document.getElementById('empDepartment').value,
        email: document.getElementById('empEmail').value,
        phone: document.getElementById('empPhone').value
    };

    const editId = document.getElementById('editEmployeeId').value;

    const transaction = db.transaction(['employees'], 'readwrite');
    const store = transaction.objectStore('employees');

    if (editId) {
        employeeData.id = parseInt(editId);
        employeeData.updatedAt = new Date().toISOString();
        
        const originalEmp = employees.find(e => e.id === parseInt(editId));
        if (originalEmp) {
            employeeData.createdAt = originalEmp.createdAt;
        }
        
        const request = store.put(employeeData);
        request.onsuccess = () => {
            showToast('Сотрудник обновлен', 'success');
            closeModal('addEmployeeModal');
            loadEmployees();
        };
        request.onerror = () => {
            showToast('Ошибка при обновлении сотрудника', 'error');
        };
    } else {
        employeeData.createdAt = new Date().toISOString();
        const request = store.add(employeeData);
        request.onsuccess = () => {
            showToast('Сотрудник добавлен', 'success');
            closeModal('addEmployeeModal');
            loadEmployees();
        };
        request.onerror = () => {
            showToast('Ошибка при добавлении сотрудника', 'error');
        };
    }
});

// Отметка времени
document.getElementById('timeForm')?.addEventListener('submit', (e) => {
    e.preventDefault();

    const employeeId = parseInt(document.getElementById('timeEmployee').value);
    const type = document.getElementById('timeType').value;
    const timeValue = new Date(document.getElementById('timeValue').value);
    const today = timeValue.toISOString().split('T')[0];

    if (!employeeId) {
        showToast('Выберите сотрудника', 'warning');
        return;
    }

    const transaction = db.transaction(['attendance'], 'readwrite');
    const store = transaction.objectStore('attendance');

    const index = store.index('employeeId');
    const range = IDBKeyRange.only(employeeId);
    
    let existingRecord = null;
    
    index.openCursor().onsuccess = (event) => {
        const cursor = event.target.result;
        
        if (cursor) {
            const record = cursor.value;
            const recordDate = new Date(record.date).toISOString().split('T')[0];
            
            if (recordDate === today) {
                existingRecord = record;
            }
            cursor.continue();
        } else {
            // Курсор завершил обход, обрабатываем отметку
            if (type === 'check-in') {
                if (existingRecord && existingRecord.checkIn) {
                    showToast('Сегодня уже был отмечен приход', 'warning');
                    return;
                }
                
                const attendanceRecord = {
                    employeeId: employeeId,
                    date: today,
                    checkIn: timeValue.toISOString(),
                    checkOut: existingRecord?.checkOut || null
                };

                if (existingRecord) {
                    attendanceRecord.id = existingRecord.id;
                    store.put(attendanceRecord);
                } else {
                    store.add(attendanceRecord);
                }
            } else {
                if (!existingRecord) {
                    showToast('Сначала нужно отметить приход', 'warning');
                    return;
                }
                
                if (existingRecord.checkOut) {
                    showToast('Уход уже был отмечен сегодня', 'warning');
                    return;
                }
                
                existingRecord.checkOut = timeValue.toISOString();
                store.put(existingRecord);
            }

            transaction.oncomplete = () => {
                showToast('Время отмечено', 'success');
                closeModal('timeModal');
                document.getElementById('timeForm').reset();
                loadAttendance();
            };
        }
    };
});

// Функции для страницы посещаемости
const renderAttendancePage = () => {
    const tbody = document.getElementById('attendanceTableBody');
    if (!tbody) return;

    const filterDate = document.getElementById('filterDate')?.value;
    const department = document.getElementById('filterDepartment')?.value || '';
    const filterType = document.getElementById('filterType')?.value || '';

    let filteredAttendance = [...attendance];

    if (filterDate) {
        filteredAttendance = filteredAttendance.filter(a => a.date === filterDate);
    }

    if (filterType) {
        if (filterType === 'check-in') {
            filteredAttendance = filteredAttendance.filter(a => a.checkIn);
        } else if (filterType === 'check-out') {
            filteredAttendance = filteredAttendance.filter(a => a.checkOut);
        }
    }

    filteredAttendance.sort((a, b) => new Date(b.date) - new Date(a.date));

    const todayTotal = document.getElementById('todayTotal');
    const todayCheckIns = document.getElementById('todayCheckIns');
    const todayCheckOuts = document.getElementById('todayCheckOuts');
    
    if (todayTotal) todayTotal.textContent = filteredAttendance.length;
    if (todayCheckIns) todayCheckIns.textContent = filteredAttendance.filter(a => a.checkIn).length;
    if (todayCheckOuts) todayCheckOuts.textContent = filteredAttendance.filter(a => a.checkOut).length;

    if (filteredAttendance.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="empty-state">
                    <i class="fas fa-calendar-times"></i>
                    <p>Нет записей о посещаемости</p>
                <\/td>
            <\/tr>
        `;
        return;
    }

    const allRecords = [];

    filteredAttendance.forEach(record => {
        const emp = employees.find(e => e.id === record.employeeId);
        if (!emp) return;

        if (department && emp.department !== department) return;

        if (record.checkIn) {
            allRecords.push({
                date: record.date,
                employee: emp,
                type: 'check-in',
                time: record.checkIn,
                status: new Date(record.checkIn).getHours() >= 9 ? 'Опоздал' : 'Вовремя'
            });
        }

        if (record.checkOut) {
            allRecords.push({
                date: record.date,
                employee: emp,
                type: 'check-out',
                time: record.checkOut,
                status: 'Уход'
            });
        }
    });

    allRecords.sort((a, b) => new Date(b.time) - new Date(a.time));

    tbody.innerHTML = allRecords.map(record => {
        const statusClass = record.status === 'Опоздал' ? 'status-late' : 
                           record.status === 'Вовремя' ? 'status-present' : '';

        return `
            <tr>
                <td>${new Date(record.date).toLocaleDateString('ru-RU')}<\/td>
                <td>${record.employee.name}<\/td>
                <td>${record.employee.department}<\/td>
                <td>${record.type === 'check-in' ? '✅ Приход' : '🚪 Уход'}<\/td>
                <td>${new Date(record.time).toLocaleTimeString()}<\/td>
                <td><span class="${statusClass}">${record.status}<\/span><\/td>
            <\/tr>
        `;
    }).join('');
};

// Функции для страницы аналитики
const renderAnalyticsPage = () => {
    const tbody = document.getElementById('analyticsTableBody');
    if (!tbody) return;

    if (employees.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="empty-state">
                    <i class="fas fa-chart-simple"></i>
                    <p>Нет данных для анализа</p>
                <\/td>
            <\/tr>
        `;
        return;
    }

    const totalDays = 30;
    const today = new Date();
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(today.getDate() - totalDays);
    
    const analyticsData = employees.map(emp => {
        const empAttendance = attendance.filter(a => {
            const aDate = new Date(a.date);
            return a.employeeId === emp.id && aDate >= thirtyDaysAgo && aDate <= today;
        });
        
        const totalDaysWorked = empAttendance.filter(a => a.checkIn).length;
        const lateDays = empAttendance.filter(a => {
            if (!a.checkIn) return false;
            const checkInTime = new Date(a.checkIn);
            return checkInTime.getHours() >= 9 && checkInTime.getMinutes() > 30;
        }).length;
        
        const totalHours = empAttendance.reduce((sum, a) => {
            if (a.checkIn && a.checkOut) {
                const hours = (new Date(a.checkOut) - new Date(a.checkIn)) / (1000 * 60 * 60);
                return sum + hours;
            }
            return sum;
        }, 0);
        
        const punctuality = totalDaysWorked > 0 ? ((totalDaysWorked - lateDays) / totalDaysWorked * 100).toFixed(1) : 0;
        
        return {
            name: emp.name,
            department: emp.department,
            totalDays: totalDaysWorked,
            lateDays: lateDays,
            punctuality: punctuality,
            hours: totalHours.toFixed(1)
        };
    });
    
    analyticsData.sort((a, b) => b.punctuality - a.punctuality);
    
    const avgAttendance = (analyticsData.reduce((sum, d) => sum + parseFloat(d.punctuality), 0) / analyticsData.length).toFixed(1);
    const avgLate = (analyticsData.reduce((sum, d) => sum + d.lateDays, 0) / analyticsData.length).toFixed(1);
    const mostPunctual = analyticsData[0]?.name || '-';
    const totalHoursAll = analyticsData.reduce((sum, d) => sum + parseFloat(d.hours), 0).toFixed(0);
    
    const avgAttendanceEl = document.getElementById('avgAttendance');
    const avgLateEl = document.getElementById('avgLate');
    const mostPunctualEl = document.getElementById('mostPunctual');
    const totalHoursEl = document.getElementById('totalHours');
    
    if (avgAttendanceEl) avgAttendanceEl.textContent = avgAttendance + '%';
    if (avgLateEl) avgLateEl.textContent = avgLate + ' дн';
    if (mostPunctualEl) mostPunctualEl.textContent = mostPunctual;
    if (totalHoursEl) totalHoursEl.textContent = totalHoursAll;
    
    tbody.innerHTML = analyticsData.map(data => {
        const punctualityClass = data.punctuality >= 90 ? 'status-present' : 
                                 data.punctuality >= 70 ? 'status-late' : 'status-absent';
        
        return `
            <tr>
                <td>${data.name}<\/td>
                <td>${data.department}<\/td>
                <td>${data.totalDays}<\/td>
                <td>${data.lateDays}<\/td>
                <td><span class="${punctualityClass}">${data.punctuality}%<\/span><\/td>
                <td>${data.hours}<\/td>
            <\/tr>
        `;
    }).join('');
};

// Показ уведомления
const showToast = (message, type = 'info') => {
    const toast = document.getElementById('toast');
    if (!toast) return;
    
    toast.textContent = message;
    toast.className = `toast ${type} show`;
    
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
};

// Обновление данных
const refreshBtn = document.getElementById('refreshBtn');
if (refreshBtn) {
    refreshBtn.addEventListener('click', () => {
        loadEmployees();
        loadAttendance();
    });
}

// Поиск и фильтрация на странице сотрудников
const searchEmployeeInput = document.getElementById('searchEmployeeInput');
if (searchEmployeeInput) {
    searchEmployeeInput.addEventListener('input', renderEmployeesPage);
}

const filterDepartment = document.getElementById('filterDepartment');
if (filterDepartment) {
    filterDepartment.addEventListener('change', () => {
        const path = window.location.pathname;
        if (path.includes('employees.html')) {
            renderEmployeesPage();
        } else if (path.includes('attendance.html')) {
            renderAttendancePage();
        }
    });
}

const sortBy = document.getElementById('sortBy');
if (sortBy) {
    sortBy.addEventListener('change', renderEmployeesPage);
}

// Фильтры для страницы посещаемости
const filterDate = document.getElementById('filterDate');
const filterType = document.getElementById('filterType');

if (filterDate) filterDate.addEventListener('change', renderAttendancePage);
if (filterType) filterType.addEventListener('change', renderAttendancePage);

// Закрытие модальных окон при клике вне их
window.onclick = (event) => {
    const modals = document.querySelectorAll('.modal');
    modals.forEach(modal => {
        if (event.target === modal) {
            modal.style.display = 'none';
            if (modal.id === 'addEmployeeModal') {
                resetAddEmployeeForm();
            }
        }
    });
};

// Инициализация
initDB();

// Обновление каждые 30 секунд
setInterval(() => {
    if (attendance.length > 0) {
        loadAttendance();
    }
    updateDateTime();
}, 30000);
