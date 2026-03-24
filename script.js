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
    const transaction = db.transaction(['employees'], 'readonly');
    const store = transaction.objectStore('employees');
    const request = store.getAll();

    request.onsuccess = () => {
        employees = request.result;
        updateKPIs();
        updateEmployeeSelect();
        
        // В зависимости от текущей страницы рендерим соответствующие компоненты
        const path = window.location.pathname;
        
        if (path.includes('employees.html')) {
            renderEmployeesPage();
        } else if (path.includes('index.html') || path === '/' || path.endsWith('/')) {
            renderDashboardEmployees();
            renderActiveEmployees();
            renderRecentAttendance();
        }
    };
};

// Загрузка отметок
const loadAttendance = () => {
    const transaction = db.transaction(['attendance'], 'readonly');
    const store = transaction.objectStore('attendance');
    const request = store.getAll();

    request.onsuccess = () => {
        attendance = request.result;
        updateKPIs();
        
        const path = window.location.pathname;
        
        if (path.includes('attendance.html')) {
            renderAttendancePage();
        } else if (path.includes('index.html') || path === '/' || path.endsWith('/')) {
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

// Функции для страницы сотрудников
const renderEmployeesPage = () => {
    const tbody = document.getElementById('employeesTableBody');
    if (!tbody) return;

    const searchTerm = document.getElementById('searchEmployeeInput')?.value.toLowerCase() || '';
    const department = document.getElementById('filterDepartment')?.value || '';
    const sortBy = document.getElementById('sortBy')?.value || 'name';

    let filteredEmployees = [...employees];

    // Поиск
    if (searchTerm) {
        filteredEmployees = filteredEmployees.filter(emp => 
            emp.name.toLowerCase().includes(searchTerm) ||
            (emp.position && emp.position.toLowerCase().includes(searchTerm)) ||
            (emp.email && emp.email.toLowerCase().includes(searchTerm))
        );
    }

    // Фильтр по отделу
    if (department) {
        filteredEmployees = filteredEmployees.filter(emp => emp.department === department);
    }

    // Сортировка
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
                </td>
            </tr>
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
                <td>${emp.name}</td>
                <td>${emp.position || '-'}</td>
                <td>${emp.department}</td>
                <td>${emp.email || '-'}</td>
                <td>${emp.phone || '-'}</td>
                <td><span class="${statusClass}">${status}</span></td>
                <td>
                    <button class="btn-small" onclick="editEmployee(${emp.id})">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn-small btn-danger" onclick="deleteEmployee(${emp.id})">
                        <i class="fas fa-trash"></i>
                    </button>
                </td>
            </tr>
        `;
    }).join('');
};

// Функция редактирования сотрудника
window.editEmployee = (id) => {
    const employee = employees.find(emp => emp.id === id);
    if (!employee) return;

    // Заполняем форму редактирования
    document.getElementById('empName').value = employee.name;
    document.getElementById('empPosition').value = employee.position || '';
    document.getElementById('empDepartment').value = employee.department;
    document.getElementById('empEmail').value = employee.email || '';
    document.getElementById('empPhone').value = employee.phone || '';

    // Меняем заголовок и кнопку в модальном окне
    document.getElementById('employeeModalTitle').textContent = 'Редактировать сотрудника';
    document.getElementById('submitEmployeeBtn').textContent = 'Сохранить';
    
    // Сохраняем ID редактируемого сотрудника
    document.getElementById('editEmployeeId').value = id;

    // Добавляем кнопку "Удалить" если её нет
    const modalActions = document.querySelector('#addEmployeeModal .modal-actions');
    const cancelBtn = document.querySelector('#addEmployeeModal .btn-secondary');
    
    if (!document.getElementById('deleteInModalBtn')) {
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

    // Открываем модальное окно
    document.getElementById('addEmployeeModal').style.display = 'flex';
};

// Функция удаления сотрудника
window.deleteEmployee = (id) => {
    if (!confirm('Вы уверены, что хотите удалить сотрудника? Это также удалит все его отметки времени.')) return;

    const transaction = db.transaction(['employees', 'attendance'], 'readwrite');
    
    // Удаляем сотрудника
    const employeeStore = transaction.objectStore('employees');
    employeeStore.delete(id);

    // Удаляем все отметки этого сотрудника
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
    document.getElementById('addEmployeeForm').reset();
    document.getElementById('employeeModalTitle').textContent = 'Добавить сотрудника';
    document.getElementById('submitEmployeeBtn').textContent = 'Добавить';
    document.getElementById('editEmployeeId').value = '';
    
    // Удаляем кнопку удаления из модального окна
    const deleteBtn = document.getElementById('deleteInModalBtn');
    if (deleteBtn) {
        deleteBtn.remove();
    }
};

// Добавление или обновление сотрудника
document.getElementById('addEmployeeForm').addEventListener('submit', (e) => {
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
        // Обновление существующего сотрудника
        employeeData.id = parseInt(editId);
        employeeData.updatedAt = new Date().toISOString();
        
        // Сохраняем оригинальную дату создания
        const originalEmp = employees.find(e => e.id === parseInt(editId));
        if (originalEmp) {
            employeeData.createdAt = originalEmp.createdAt;
        }
        
        const request = store.put(employeeData);

        request.onsuccess = () => {
            showToast('Сотрудник обновлен', 'success');
            closeModal('addEmployeeModal');
            resetAddEmployeeForm();
            loadEmployees();
        };

        request.onerror = () => {
            showToast('Ошибка при обновлении сотрудника', 'error');
        };
    } else {
        // Добавление нового сотрудника
        employeeData.createdAt = new Date().toISOString();
        const request = store.add(employeeData);

        request.onsuccess = () => {
            showToast('Сотрудник добавлен', 'success');
            closeModal('addEmployeeModal');
            resetAddEmployeeForm();
            loadEmployees();
        };

        request.onerror = () => {
            showToast('Ошибка при добавлении сотрудника', 'error');
        };
    }
});

// Открытие модального окна добавления сотрудника
window.openAddEmployeeModal = () => {
    resetAddEmployeeForm();
    document.getElementById('addEmployeeModal').style.display = 'flex';
};

// Закрытие модального окна
window.closeModal = (modalId) => {
    document.getElementById(modalId).style.display = 'none';
    if (modalId === 'addEmployeeModal') {
        resetAddEmployeeForm();
    }
};

// Показ уведомления
const showToast = (message, type = 'info') => {
    const toast = document.getElementById('toast');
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

// Функции для страницы посещаемости (если нужно)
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

    // Сортируем по дате (сначала новые)
    filteredAttendance.sort((a, b) => new Date(b.date) - new Date(a.date));

    // Обновляем статистику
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
                </td>
            </tr>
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

    // Сортируем по времени
    allRecords.sort((a, b) => new Date(b.time) - new Date(a.time));

    tbody.innerHTML = allRecords.map(record => {
        const statusClass = record.status === 'Опоздал' ? 'status-late' : 
                           record.status === 'Вовремя' ? 'status-present' : '';

        return `
            <tr>
                <td>${new Date(record.date).toLocaleDateString('ru-RU')}</td>
                <td>${record.employee.name}</td>
                <td>${record.employee.department}</td>
                <td>${record.type === 'check-in' ? '✅ Приход' : '🚪 Уход'}</td>
                <td>${new Date(record.time).toLocaleTimeString()}</td>
                <td><span class="${statusClass}">${record.status}</span></td>
            </tr>
        `;
    }).join('');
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
                </td>
            </tr>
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
                <td>${emp.name}</td>
                <td>${emp.position || '-'}</td>
                <td>${emp.department}</td>
                <td><span class="${statusClass}">${status}</span></td>
                <td>${todayAttendance?.checkIn ? new Date(todayAttendance.checkIn).toLocaleTimeString() : '-'}</td>
            </tr>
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

// Обновление селекта сотрудников для модального окна отметки времени
const updateEmployeeSelect = () => {
    const select = document.getElementById('timeEmployee');
    if (!select) return;
    
    select.innerHTML = '<option value="">Выберите сотрудника</option>' +
        employees.map(emp => 
            `<option value="${emp.id}">${emp.name} (${emp.department})</option>`
        ).join('');
};

// Отметка времени (для модального окна)
document.getElementById('timeForm')?.addEventListener('submit', (e) => {
    e.preventDefault();

    const employeeId = parseInt(document.getElementById('timeEmployee').value);
    const type = document.getElementById('timeType').value;
    const timeValue = new Date(document.getElementById('timeValue').value);
    const today = timeValue.toISOString().split('T')[0];

    const transaction = db.transaction(['attendance'], 'readwrite');
    const store = transaction.objectStore('attendance');

    // Ищем существующую запись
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
            } else {
                cursor.continue();
            }
        }

        // После завершения курсора обрабатываем отметку
        setTimeout(() => {
            if (type === 'check-in') {
                if (existingRecord && existingRecord.checkIn) {
                    showToast('Сегодня уже был отмечен приход', 'warning');
                    return;
                }
                
                const attendance = {
                    employeeId: employeeId,
                    date: today,
                    checkIn: timeValue.toISOString(),
                    checkOut: existingRecord?.checkOut || null
                };

                if (existingRecord) {
                    attendance.id = existingRecord.id;
                    store.put(attendance);
                } else {
                    store.add(attendance);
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
        }, 100);
    };
});

// Открытие модального окна отметки прихода (для главной страницы)
window.openCheckInModal = () => {
    const modal = document.getElementById('timeModal');
    if (!modal) return;
    
    document.getElementById('timeModalTitle').textContent = 'Отметить приход';
    document.getElementById('timeType').value = 'check-in';
    document.getElementById('timeSubmitBtn').textContent = 'Отметить приход';
    modal.style.display = 'flex';
    
    // Устанавливаем текущее время
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    document.getElementById('timeValue').value = `${year}-${month}-${day}T${hours}:${minutes}`;
};

// Открытие модального окна отметки ухода (для главной страницы)
window.openCheckOutModal = () => {
    const modal = document.getElementById('timeModal');
    if (!modal) return;
    
    document.getElementById('timeModalTitle').textContent = 'Отметить уход';
    document.getElementById('timeType').value = 'check-out';
    document.getElementById('timeSubmitBtn').textContent = 'Отметить уход';
    modal.style.display = 'flex';
    
    // Устанавливаем текущее время
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    document.getElementById('timeValue').value = `${year}-${month}-${day}T${hours}:${minutes}`;
};

// Инициализация при загрузке страницы
document.addEventListener('DOMContentLoaded', () => {
    // Добавляем обработчики для фильтров на странице посещаемости
    const filterDate = document.getElementById('filterDate');
    const filterType = document.getElementById('filterType');
    
    if (filterDate) filterDate.addEventListener('change', renderAttendancePage);
    if (filterType) filterType.addEventListener('change', renderAttendancePage);
});

// Инициализация базы данных
initDB();

// Обновление каждые 30 секунд
setInterval(() => {
    loadAttendance();
    updateDateTime();
}, 30000);