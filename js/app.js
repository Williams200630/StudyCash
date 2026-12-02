// ========================================
// STUDYCASH
// Основная логика приложения
// ========================================

const SUPABASE_URL = "https://hftlrygmnrmofnmkvhjb.supabase.co";
const SUPABASE_KEY = "sb_publishable_Co87zTDbT4HQ5NndAh1gCw_0pGM0bW-";

const db = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

console.log("Supabase подключён");
// Стоимость одного часа
const HOURLY_RATE = 500;
async function saveWorkToSupabase(work) {

    // Ищем студента
    let { data: students, error: studentError } =
        await db
            .from("students")
            .select("id, name")
            .eq("name", work.student)
            .limit(1);

    if (studentError) {
        throw studentError;
    }

    let studentId;

    // Если студент уже существует
    if (students && students.length > 0) {

        studentId = students[0].id;

    } else {

        // Если студента ещё нет — создаём
        const { data: newStudent, error: insertStudentError } =
            await db
                .from("students")
                .insert({
                    name: work.student
                })
                .select()
                .single();

        if (insertStudentError) {
            throw insertStudentError;
        }

        studentId = newStudent.id;
    }


    // Создаём работу
    const { data: newWork, error: workError } =
        await db
            .from("works")
            .insert({
                student_id: studentId,
                subject: work.subject,
                work_type: work.workType,
                work_number: work.workNumber,
                hours: work.hours,
                minutes: work.minutes,
                total_minutes: work.totalMinutes,
                price: work.price
            })
            .select()
            .single();

    if (workError) {
        throw workError;
    }

    return newWork;
}


// ========================================
// Получение данных
// ========================================

function getWorks() {

    const works = localStorage.getItem("studyCashWorks");

    if (works) {
        return JSON.parse(works);
    }

    return [];
}


// ========================================
// Сохранение данных
// ========================================

function saveWorks(works) {

    localStorage.setItem(
        "studyCashWorks",
        JSON.stringify(works)
    );
}
/* ============================= */
/* ПЛАТЕЖИ */
/* ============================= */

function getPayments() {

    const payments =
        localStorage.getItem("studyCashPayments");

    if (payments) {
        return JSON.parse(payments);
    }

    return [];
}


function savePayments(payments) {

    localStorage.setItem(
        "studyCashPayments",
        JSON.stringify(payments)
    );

}


// ========================================
// Расчёт стоимости
// ========================================

function calculatePrice(hours, minutes) {

    const totalMinutes =
        (hours * 60) + minutes;

    const price =
        totalMinutes * HOURLY_RATE / 60;

    return price;
}


// ========================================
// Форматирование денег
// ========================================

function formatMoney(value) {

    return value.toLocaleString("ru-RU", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }) + " ₽";
}


// ========================================
// ФОРМА ДОБАВЛЕНИЯ РАБОТЫ
// ========================================

const workForm =
    document.getElementById("work-form");


if (workForm) {

    const hoursInput =
        document.getElementById("hours");

    const minutesInput =
        document.getElementById("minutes");

    const calculatedTime =
        document.getElementById("calculated-time");

    const calculatedPrice =
        document.getElementById("calculated-price");


    // ------------------------------------
    // Пересчёт стоимости
    // ------------------------------------

    function updateCalculation() {

        let hours =
            Number(hoursInput.value) || 0;

        let minutes =
            Number(minutesInput.value) || 0;


        // Если введено больше 59 минут,
        // переводим лишние минуты в часы

        if (minutes >= 60) {

            hours += Math.floor(minutes / 60);

            minutes = minutes % 60;

            hoursInput.value = hours;
            minutesInput.value = minutes;
        }


        const price =
            calculatePrice(hours, minutes);


        calculatedTime.textContent =
            `${hours} ч ${minutes} мин`;


        calculatedPrice.textContent =
            formatMoney(price);
    }


    // Пересчитываем при изменении времени

    hoursInput.addEventListener(
        "input",
        updateCalculation
    );

    minutesInput.addEventListener(
        "input",
        updateCalculation
    );


    // ------------------------------------
    // Добавление работы
    // ------------------------------------

    workForm.addEventListener(
        "submit",
        async function (event) {

            event.preventDefault();


            const student =
                document.getElementById("student")
                    .value
                    .trim();


            const subject =
                document.getElementById("subject")
                    .value;


            const workType =
                document.getElementById("work-type")
                    .value;


            const workNumber =
                document.getElementById("work-number")
                    .value
                    .trim();


            const hours =
                Number(hoursInput.value) || 0;


            const minutes =
                Number(minutesInput.value) || 0;


            const totalMinutes =
                (hours * 60) + minutes;


            // Проверяем, что время указано

            if (totalMinutes <= 0) {

                alert(
                    "Укажи потраченное время."
                );

                return;
            }


            // Считаем стоимость

            const price =
                calculatePrice(hours, minutes);


            // Создаём новую работу

            const newWork = {

                id: Date.now(),

                student: student,

                subject: subject,

                workType: workType,

                workNumber: workNumber,

                hours: hours,

                minutes: minutes,

                totalMinutes: totalMinutes,

                price: price,

                paid: 0,

                date: new Date().toISOString()

            };


            try {

                // Сохраняем работу в Supabase


                await saveWorkToSupabase({
                    student: student,
                    subject: subject,
                    workType: workType,
                    workNumber: workNumber,
                    hours: hours,
                    minutes: minutes,
                    totalMinutes: hours * 60 + minutes,
                    price: price
                });

// Пока также сохраняем в localStorage,
// чтобы существующие страницы продолжали работать

                const works = getWorks();

                works.push(newWork);

                saveWorks(works);

                alert(
                    `Работа добавлена!\n\n` +
                    `${student}\n` +
                    `${subject}\n` +
                    `${workType} №${workNumber}\n\n` +
                    `Время: ${hours} ч ${minutes} мин\n` +
                    `Стоимость: ${formatMoney(price)}`
                );

                window.location.href = "index.html";

            } catch (error) {

                console.error(
                    "Ошибка сохранения работы в Supabase:",
                    error
                );

                alert(
                    "Не удалось сохранить работу в Supabase.\n\n" +
                    "Открой консоль браузера (F12) и посмотри ошибку."
                );

            }
        }
    );


    // Первоначальный расчёт

    updateCalculation();
}
// ========================================
// СТАТИСТИКА ГЛАВНОЙ СТРАНИЦЫ
// ========================================

async function updateDashboard() {

    try {

        // ========================================
        // ЗАГРУЖАЕМ ТОЛЬКО АКТИВНЫХ СТУДЕНТОВ
        // ========================================

        const {
            data: students,
            error: studentsError
        } = await db
            .from("students")
            .select("id, name")
            .eq("archived", false);

        if (studentsError) {
            throw studentsError;
        }


        // ========================================
        // ЗАГРУЖАЕМ ВСЕ РАБОТЫ
        // ========================================

        const {
            data: allWorks,
            error: worksError
        } = await db
            .from("works")
            .select("*");

        if (worksError) {
            throw worksError;
        }


        // ========================================
        // ЗАГРУЖАЕМ ВСЕ ОПЛАТЫ
        // ========================================

        const {
            data: allPayments,
            error: paymentsError
        } = await db
            .from("payments")
            .select("*");

        if (paymentsError) {
            throw paymentsError;
        }


        // ========================================
        // ID АКТИВНЫХ СТУДЕНТОВ
        // ========================================

        const activeStudentIds =
            new Set(
                students.map(function (student) {
                    return student.id;
                })
            );


        // ========================================
        // ОСТАВЛЯЕМ РАБОТЫ ТОЛЬКО АКТИВНЫХ
        // ========================================

        const works =
            allWorks.filter(function (work) {
                return activeStudentIds.has(
                    work.student_id
                );
            });


        // ========================================
        // ОСТАВЛЯЕМ ОПЛАТЫ ТОЛЬКО АКТИВНЫХ
        // ========================================

        const payments =
            allPayments.filter(function (payment) {
                return activeStudentIds.has(
                    payment.student_id
                );
            });


        // ========================================
        // СЧИТАЕМ
        // ========================================

        const studentsCount =
            students.length;

        const worksCount =
            works.length;

        let totalMinutes = 0;
        let totalMoney = 0;
        let paidMoney = 0;


        works.forEach(function (work) {

            totalMinutes +=
                Number(work.total_minutes || 0);

            totalMoney +=
                Number(work.price || 0);

        });


        payments.forEach(function (payment) {

            paidMoney +=
                Number(payment.amount || 0);

        });


        const debtMoney =
            totalMoney - paidMoney;


        // ========================================
        // ВЫВОДИМ НА ГЛАВНУЮ
        // ========================================

        const studentsElement =
            document.getElementById("students-count");

        const worksElement =
            document.getElementById("works-count");

        const timeElement =
            document.getElementById("total-time");

        const moneyElement =
            document.getElementById("total-money");

        const paidElement =
            document.getElementById("paid-money");

        const debtElement =
            document.getElementById("debt-money");


        if (studentsElement) {
            studentsElement.textContent =
                studentsCount;
        }


        if (worksElement) {
            worksElement.textContent =
                worksCount;
        }


        if (timeElement) {

            const hours =
                Math.floor(
                    totalMinutes / 60
                );

            const minutes =
                totalMinutes % 60;

            timeElement.textContent =
                `${hours} ч ${minutes} мин`;

        }


        if (moneyElement) {

            moneyElement.textContent =
                `${totalMoney.toFixed(2)} ₽`;

        }


        if (paidElement) {

            paidElement.textContent =
                `${paidMoney.toFixed(2)} ₽`;

        }


        if (debtElement) {

            debtElement.textContent =
                `${debtMoney.toFixed(2)} ₽`;

        }

    } catch (error) {

        console.error(
            "Ошибка загрузки данных с Supabase:",
            error
        );

    }
}
// ========================================
// ЗАПУСК ГЛАВНОЙ СТРАНИЦЫ
// ========================================

document.addEventListener("DOMContentLoaded", function () {

    if (document.getElementById("students-count")) {
        updateDashboard();
    }

});
// ========================================
// СТРАНИЦА СТУДЕНТОВ
// ========================================

const studentsList =
    document.getElementById("students-list");


if (studentsList) {

    async function renderStudents(searchText = "") {

        // Показываем загрузку

        studentsList.innerHTML = `
        <div class="no-students">
            <h3>Загрузка...</h3>
            <p>Получаем данные из базы.</p>
        </div>
    `;


        // Получаем студентов

        const {data: students, error: studentsError} =
            await db
                .from("students")
                .select("*")
                .eq("archived", false)
                .order("name");


        // Проверяем ошибку

        if (studentsError) {

            console.error(
                "Ошибка загрузки студентов:",
                studentsError
            );

            studentsList.innerHTML = `
            <div class="no-students">
                <h3>Не удалось загрузить студентов</h3>
                <p>
                    Проверь подключение к Supabase.
                </p>
            </div>
        `;

            return;
        }


        // Получаем все работы

        const {data: works, error: worksError} =
            await db
                .from("works")
                .select("*");


        // Проверяем ошибку

        if (worksError) {

            console.error(
                "Ошибка загрузки работ:",
                worksError
            );

            studentsList.innerHTML = `
            <div class="no-students">
                <h3>Не удалось загрузить работы</h3>
                <p>
                    Проверь подключение к Supabase.
                </p>
            </div>
        `;

            return;
        }


        // Фильтр поиска

        const filteredStudents =
            students.filter(function (student) {

                return student.name
                    .toLowerCase()
                    .includes(
                        searchText.toLowerCase()
                    );

            });


        // Если студентов нет

        if (filteredStudents.length === 0) {

            studentsList.innerHTML = `

            <div class="no-students">

                <h3>Студентов пока нет</h3>

                <p>
                    Добавь первую работу,
                    чтобы здесь появился студент.
                </p>

            </div>

        `;

            return;
        }


        // Очищаем список

        studentsList.innerHTML = "";


        // Создаём карточки студентов
        // Используем for...of, потому что внутри есть await

        for (const student of filteredStudents) {

            // Работы этого студента

            const studentWorks =
                works.filter(function (work) {

                    return work.student_id === student.id;

                });


            // Общее время

            let totalMinutes = 0;

            studentWorks.forEach(
                function (work) {

                    totalMinutes +=
                        Number(work.total_minutes) || 0;

                }
            );


            const hours =
                Math.floor(
                    totalMinutes / 60
                );


            const minutes =
                totalMinutes % 60;


            // Начислено

            let totalMoney = 0;

            studentWorks.forEach(
                function (work) {

                    totalMoney +=
                        Number(work.price) || 0;

                }
            );


            // ========================================
            // ОПЛАЧЕНО
            // ========================================

            let paidMoney = 0;


            const {
                data: studentPayments,
                error: paymentsError
            } = await db
                .from("payments")
                .select("amount")
                .eq("student_id", student.id);


            // Проверяем ошибку

            if (paymentsError) {

                console.error(
                    "Ошибка загрузки оплат студента:",
                    paymentsError
                );

            } else {

                studentPayments.forEach(
                    function (payment) {

                        paidMoney +=
                            Number(payment.amount) || 0;

                    }
                );

            }


            // ========================================
            // ДОЛГ
            // ========================================

            const debt =
                totalMoney - paidMoney;


            // ========================================
// СОЗДАЁМ КАРТОЧКУ
// ========================================

            const card =
                document.createElement("div");

            card.className =
                "student-card";

            card.innerHTML = `

    <div class="student-card-header">

        <div class="student-avatar">
            👤
        </div>

        <div>

            <div class="student-name">
                ${student.name}
            </div>

        </div>

    </div>

    <div class="student-info">

        <div class="student-info-item">

            <span>
                Работ
            </span>

            <strong>
                ${studentWorks.length}
            </strong>

        </div>

        <div class="student-info-item">

            <span>
                Общее время
            </span>

            <strong>
                ${hours} ч ${minutes} мин
            </strong>

        </div>

        <div class="student-info-item">

            <span>
                Начислено
            </span>

            <strong>
                ${formatMoney(totalMoney)}
            </strong>

        </div>

        <div class="student-info-item">

            <span>
                Оплачено
            </span>

            <strong>
                ${formatMoney(paidMoney)}
            </strong>

        </div>

    </div>

    <div class="student-debt">

        <span>
            Осталось получить
        </span>

        <strong>
            ${formatMoney(debt)}
        </strong>

    </div>

`;

// ========================================
// ОТКРЫТИЕ СТРАНИЦЫ СТУДЕНТА
// ========================================

            card.addEventListener(
                "click",
                function () {

                    window.location.href =
                        `student.html?name=${encodeURIComponent(student.name)}`;

                }
            );

// ========================================
// КНОПКА АРХИВАЦИИ
// ========================================

            const deleteButton =
                document.createElement("button");

            deleteButton.type =
                "button";

            deleteButton.textContent =
                "🗑️ Архивировать";

            deleteButton.style.marginTop =
                "12px";

            deleteButton.style.padding =
                "8px 12px";

            deleteButton.style.border =
                "none";

            deleteButton.style.borderRadius =
                "8px";

            deleteButton.style.cursor =
                "pointer";

            deleteButton.addEventListener(
                "click",
                async function (event) {

                    event.stopPropagation();

                    // Проверяем задолженность
                    if (debt > 0) {

                        alert(
                            `Нельзя архивировать студента «${student.name}».\n\n` +
                            `За ним числится долг: ${formatMoney(debt)}`
                        );

                        return;
                    }

                    const confirmed =
                        confirm(
                            `Архивировать студента «${student.name}»?\n\n` +
                            `Его старые работы и оплаты сохранятся в истории.`
                        );

                    if (!confirmed) {
                        return;
                    }

                    try {

                        const { error } =
                            await db
                                .from("students")
                                .update({
                                    archived: true
                                })
                                .eq("id", student.id);

                        if (error) {
                            throw error;
                        }

                        alert(
                            `Студент «${student.name}» перемещён в архив.`
                        );

                        renderStudents(
                            searchInput
                                ? searchInput.value
                                : ""
                        );

                    } catch (error) {

                        console.error(
                            "Ошибка архивации студента:",
                            error
                        );

                        alert(
                            "Не удалось архивировать студента.\n\n" +
                            error.message
                        );
                    }
                }
            );

// Добавляем кнопку в карточку
            card.appendChild(deleteButton);

// Добавляем карточку на страницу
            studentsList.appendChild(card);

        }

    }


// ========================================
// ПЕРВЫЙ ЗАПУСК
// ========================================

    renderStudents();


// ========================================
// ПОИСК
// ========================================

    const searchInput =
        document.getElementById(
            "student-search"
        );


    if (searchInput) {

        searchInput.addEventListener(
            "input",
            function () {

                renderStudents(
                    searchInput.value
                );

            }
        );

    }
}
/* ============================= */
/* ИСТОРИЯ */
/* ============================= */

const historyList =
    document.getElementById("history-list");


if (historyList) {

    let currentHistoryFilter = "all";


    // ========================================
    // ФОРМАТ ДАТЫ
    // ========================================

    function formatDate(dateString) {

        const date =
            new Date(dateString);


        return date.toLocaleDateString(
            "ru-RU",
            {
                day: "2-digit",
                month: "2-digit",
                year: "numeric"
            }
        );

    }


    // ========================================
    // ЗАГРУЗКА ИСТОРИИ ИЗ SUPABASE
    // ========================================

    async function renderHistory() {

        // Показываем загрузку

        historyList.innerHTML = `
            <div class="history-empty">
                Загрузка истории...
            </div>
        `;


        // ========================================
        // ПОЛУЧАЕМ СТУДЕНТОВ
        // ========================================

        const {
            data: students,
            error: studentsError
        } = await db
            .from("students")
            .select("id, name");


        if (studentsError) {

            console.error(
                "Ошибка загрузки студентов:",
                studentsError
            );

            historyList.innerHTML = `
                <div class="history-empty">
                    Не удалось загрузить историю.
                </div>
            `;

            return;
        }


        // ========================================
        // ПОЛУЧАЕМ РАБОТЫ
        // ========================================

        const {
            data: works,
            error: worksError
        } = await db
            .from("works")
            .select("*");


        if (worksError) {

            console.error(
                "Ошибка загрузки работ:",
                worksError
            );

            historyList.innerHTML = `
                <div class="history-empty">
                    Не удалось загрузить историю работ.
                </div>
            `;

            return;
        }


        // ========================================
        // ПОЛУЧАЕМ ОПЛАТЫ
        // ========================================

        const {
            data: payments,
            error: paymentsError
        } = await db
            .from("payments")
            .select("*");


        if (paymentsError) {

            console.error(
                "Ошибка загрузки оплат:",
                paymentsError
            );

            historyList.innerHTML = `
                <div class="history-empty">
                    Не удалось загрузить историю оплат.
                </div>
            `;

            return;
        }


        // ========================================
        // СОЗДАЁМ ИСТОРИЮ
        // ========================================

        let historyItems = [];


        // ========================================
        // ДОБАВЛЯЕМ РАБОТЫ
        // ========================================

        if (
            currentHistoryFilter === "all" ||
            currentHistoryFilter === "works"
        ) {

            works.forEach(
                function (work) {

                    const student =
                        students.find(
                            function (item) {

                                return (
                                    item.id ===
                                    work.student_id
                                );

                            }
                        );


                    const studentName =
                        student
                            ? student.name
                            : "Неизвестный студент";


                    historyItems.push({

                        type: "work",

                        date:
                        work.created_at,

                        student:
                        studentName,

                        title:
                            `${work.work_type} №${work.work_number}`,

                        description:
                            `${work.subject} • ${work.hours} ч ${work.minutes} мин`,

                        amount:
                            Number(work.price) || 0

                    });

                }
            );

        }


        // ========================================
        // ДОБАВЛЯЕМ ОПЛАТЫ
        // ========================================

        if (
            currentHistoryFilter === "all" ||
            currentHistoryFilter === "payments"
        ) {

            payments.forEach(
                function (payment) {

                    const student =
                        students.find(
                            function (item) {

                                return (
                                    item.id ===
                                    payment.student_id
                                );

                            }
                        );


                    const studentName =
                        student
                            ? student.name
                            : "Неизвестный студент";


                    historyItems.push({

                        type: "payment",

                        date:
                        payment.created_at,

                        student:
                        studentName,

                        title:
                            "Получена оплата",

                        description:
                            "Оплата от студента",

                        amount:
                            Number(payment.amount) || 0

                    });

                }
            );

        }


        // ========================================
        // ПОИСК
        // ========================================

        const searchInput =
            document.getElementById(
                "history-search"
            );


        const searchText =
            searchInput
                ? searchInput.value
                    .trim()
                    .toLowerCase()
                : "";


        if (searchText) {

            historyItems =
                historyItems.filter(
                    function (item) {

                        return item.student
                            .toLowerCase()
                            .includes(searchText);

                    }
                );

        }


        // ========================================
        // СОРТИРОВКА
        // НОВЫЕ СОБЫТИЯ СВЕРХУ
        // ========================================

        historyItems.sort(
            function (a, b) {

                return (
                    new Date(b.date) -
                    new Date(a.date)
                );

            }
        );


        // ========================================
        // ОЧИЩАЕМ СПИСОК
        // ========================================

        historyList.innerHTML = "";


        // ========================================
        // ЕСЛИ НИЧЕГО НЕ НАЙДЕНО
        // ========================================

        if (historyItems.length === 0) {

            historyList.innerHTML = `
                <div class="history-empty">
                    По заданным условиям ничего не найдено.
                </div>
            `;

            return;
        }


        // ========================================
        // СОЗДАЁМ ЭЛЕМЕНТЫ ИСТОРИИ
        // ========================================

        historyItems.forEach(
            function (item) {

                const historyItem =
                    document.createElement("div");


                historyItem.className =
                    "history-item";


                // Если это оплата

                if (item.type === "payment") {

                    historyItem.classList.add(
                        "history-payment"
                    );

                }


                // ========================================
                // ЛЕВАЯ ЧАСТЬ
                // ========================================

                const main =
                    document.createElement("div");


                main.className =
                    "history-item-main";


                const icon =
                    document.createElement("div");


                icon.className =
                    "history-item-icon";


                icon.textContent =
                    item.type === "payment"
                        ? "💰"
                        : "📚";


                const textBlock =
                    document.createElement("div");


                const title =
                    document.createElement("h3");


                title.className =
                    "history-item-title";


                title.textContent =
                    `${item.student} — ${item.title}`;


                const description =
                    document.createElement("p");


                description.className =
                    "history-item-description";


                description.textContent =
                    item.description;


                textBlock.appendChild(title);

                textBlock.appendChild(
                    description
                );


                main.appendChild(icon);

                main.appendChild(textBlock);


                // ========================================
                // ПРАВАЯ ЧАСТЬ
                // ========================================

                const right =
                    document.createElement("div");


                right.className =
                    "history-item-right";


                const price =
                    document.createElement("span");


                price.className =
                    "history-item-price";


                price.textContent =
                    item.type === "payment"
                        ? `+${formatMoney(item.amount)}`
                        : formatMoney(item.amount);


                const date =
                    document.createElement("span");


                date.className =
                    "history-item-date";


                date.textContent =
                    formatDate(item.date);


                right.appendChild(price);

                right.appendChild(date);


                // ========================================
                // СОБИРАЕМ ЭЛЕМЕНТ
                // ========================================

                historyItem.appendChild(main);

                historyItem.appendChild(right);


                historyList.appendChild(
                    historyItem
                );

            }
        );

    }


    // ========================================
    // ПЕРЕКЛЮЧЕНИЕ ФИЛЬТРОВ
    // ========================================

    const filterButtons =
        document.querySelectorAll(
            ".history-filter"
        );


    filterButtons.forEach(
        function (button) {

            button.addEventListener(
                "click",
                function () {

                    filterButtons.forEach(
                        function (item) {

                            item.classList.remove(
                                "active"
                            );

                        }
                    );


                    this.classList.add(
                        "active"
                    );


                    currentHistoryFilter =
                        this.dataset.filter;


                    renderHistory();

                }
            );

        }
    );


    // ========================================
    // ПОИСК
    // ========================================

    const historySearch =
        document.getElementById(
            "history-search"
        );


    if (historySearch) {

        historySearch.addEventListener(
            "input",
            function () {

                renderHistory();

            }
        );

    }


    // ========================================
    // ПЕРВЫЙ ЗАПУСК
    // ========================================

    renderHistory();

}

// ========================================
// ОПЛАТА СТУДЕНТА — SUPABASE
// ========================================

const paymentButton =
    document.getElementById("add-payment-button");


if (paymentButton) {

    paymentButton.addEventListener(
        "click",
        async function () {

            const paymentInput =
                document.getElementById("payment-amount");

            const amount =
                Number(paymentInput.value);


            // Проверяем сумму

            if (!amount || amount <= 0) {

                alert("Укажи сумму оплаты.");

                return;
            }


            // Получаем имя студента из URL

            const urlParams =
                new URLSearchParams(
                    window.location.search
                );

            const studentName =
                urlParams.get("name");


            if (!studentName) {

                alert(
                    "Не удалось определить студента."
                );

                return;
            }


            try {

                // ========================================
                // ИЩЕМ СТУДЕНТА
                // ========================================

                const { data: student, error: studentError } =
                    await db
                        .from("students")
                        .select("id, name")
                        .eq("name", studentName)
                        .single();


                if (studentError) {
                    throw studentError;
                }


                // ========================================
                // СОХРАНЯЕМ ОПЛАТУ В SUPABASE
                // ========================================

                const { error: paymentError } =
                    await db
                        .from("payments")
                        .insert({
                            student_id: student.id,
                            amount: amount
                        });


                if (paymentError) {
                    throw paymentError;
                }


                // ========================================
                // ОБНОВЛЯЕМ ОТОБРАЖЕНИЕ
                // ========================================

                const paidElement =
                    document.getElementById(
                        "student-paid-money"
                    );


                if (paidElement) {

                    const { data: payments } =
                        await db
                            .from("payments")
                            .select("amount")
                            .eq(
                                "student_id",
                                student.id
                            );


                    let totalPaid = 0;


                    if (payments) {

                        payments.forEach(
                            function (payment) {

                                totalPaid +=
                                    Number(
                                        payment.amount
                                    ) || 0;

                            }
                        );

                    }


                    paidElement.textContent =
                        formatMoney(totalPaid);
                }


                // ========================================
                // ПЕРЕСЧИТЫВАЕМ ДОЛГ
                // ========================================

                const debtElement =
                    document.getElementById(
                        "student-debt-money"
                    );


                if (debtElement) {

                    const { data: works } =
                        await db
                            .from("works")
                            .select("price")
                            .eq(
                                "student_id",
                                student.id
                            );


                    let totalMoney = 0;


                    if (works) {

                        works.forEach(
                            function (work) {

                                totalMoney +=
                                    Number(
                                        work.price
                                    ) || 0;

                            }
                        );

                    }


                    const { data: payments } =
                        await db
                            .from("payments")
                            .select("amount")
                            .eq(
                                "student_id",
                                student.id
                            );


                    let totalPaid = 0;


                    if (payments) {

                        payments.forEach(
                            function (payment) {

                                totalPaid +=
                                    Number(
                                        payment.amount
                                    ) || 0;

                            }
                        );

                    }


                    const debt =
                        totalMoney - totalPaid;


                    debtElement.textContent =
                        formatMoney(debt);
                }


                // Очищаем поле

                paymentInput.value = "";

                document.dispatchEvent(new CustomEvent("studycash:refresh-student"));


                alert(
                    `Оплата ${formatMoney(amount)} успешно добавлена.`
                );


            } catch (error) {

                console.error(
                    "Ошибка сохранения оплаты:",
                    error
                );


                alert(
                    "Не удалось сохранить оплату в Supabase.\n\n" +
                    "Подробности смотри в консоли браузера."
                );

            }

        }
    );

}
// ========================================
// СТРАНИЦА КОНКРЕТНОГО СТУДЕНТА
// ========================================

const studentWorksList =
    document.getElementById("student-works-list");


if (studentWorksList) {

    function showStudentLoadError(error) {
        console.error("Ошибка загрузки страницы студента:", error);
        document.dispatchEvent(new CustomEvent("studycash:student-load-error", {detail: error}));
        studentWorksList.textContent =
            "Не удалось загрузить данные студента. " +
            (error.message || "Проверь подключение к интернету и обнови страницу.");
    }

    async function renderStudentPage() {

        studentWorksList.textContent = "Загрузка работ...";

        // Получаем имя студента из адреса

        const params =
            new URLSearchParams(
                window.location.search
            );

        const studentName =
            params.get("name");


        // Если имя не передано

        if (!studentName) {

            showStudentLoadError(new Error("Не указано имя студента в ссылке."));

            console.error(
                "Не указано имя студента"
            );

            return;
        }


        // ========================================
        // ПОЛУЧАЕМ СТУДЕНТА
        // ========================================

        const {
            data: students,
            error: studentError
        } = await db
            .from("students")
            .select("*")
            .eq("name", studentName)
            .limit(1);


        if (studentError) {

            showStudentLoadError(studentError);

            console.error(
                "Ошибка загрузки студента:",
                studentError
            );

            return;
        }


        if (!students || students.length === 0) {

            showStudentLoadError(new Error("Студент не найден."));

            console.error(
                "Студент не найден:",
                studentName
            );

            return;
        }


        const student =
            students[0];


        // ========================================
        // ПОЛУЧАЕМ РАБОТЫ СТУДЕНТА
        // ========================================

        const {
            data: works,
            error: worksError
        } = await db
            .from("works")
            .select("*")
            .eq("student_id", student.id)
            .order(
                "created_at",
                {
                    ascending: false
                }
            );


        if (worksError) {

            showStudentLoadError(worksError);

            console.error(
                "Ошибка загрузки работ:",
                worksError
            );

            return;
        }


        // ========================================
        // ЗАГОЛОВОК
        // ========================================

        const titleElement =
            document.getElementById(
                "student-title"
            );


        if (titleElement) {

            titleElement.textContent =
                student.name;

        }


        const subtitleElement =
            document.getElementById(
                "student-subtitle"
            );


        if (subtitleElement) {

            subtitleElement.textContent =
                "Информация о выполненных работах и оплате";

        }


        // ========================================
        // КОЛИЧЕСТВО РАБОТ
        // ========================================

        const worksCountElement =
            document.getElementById(
                "student-works-count"
            );


        if (worksCountElement) {

            worksCountElement.textContent =
                works.length;

        }


        // ========================================
        // ОБЩЕЕ ВРЕМЯ
        // ========================================

        let totalMinutes = 0;


        works.forEach(
            function (work) {

                totalMinutes +=
                    Number(
                        work.total_minutes
                    ) || 0;

            }
        );


        const totalHours =
            Math.floor(
                totalMinutes / 60
            );


        const remainingMinutes =
            totalMinutes % 60;


        const totalTimeElement =
            document.getElementById(
                "student-total-time"
            );


        if (totalTimeElement) {

            totalTimeElement.textContent =
                `${totalHours} ч ${remainingMinutes} мин`;

        }


        // ========================================
        // ОБЩАЯ СУММА
        // ========================================

        let totalMoney = 0;


        works.forEach(
            function (work) {

                totalMoney +=
                    Number(
                        work.price
                    ) || 0;

            }
        );


        const totalMoneyElement =
            document.getElementById(
                "student-total-money"
            );


        if (totalMoneyElement) {

            totalMoneyElement.textContent =
                formatMoney(totalMoney);

        }


        // ========================================
        // ОПЛАЧЕНО
        // ========================================

        let paidMoney = 0;


        const {
            data: payments,
            error: paymentsError
        } = await db
            .from("payments")
            .select("amount")
            .eq(
                "student_id",
                student.id
            );


        if (paymentsError) {

            console.error(
                "Ошибка загрузки оплат:",
                paymentsError
            );

        } else {

            payments.forEach(
                function (payment) {

                    paidMoney +=
                        Number(
                            payment.amount
                        ) || 0;

                }
            );

        }


        const paidMoneyElement =
            document.getElementById(
                "student-paid-money"
            );


        if (paidMoneyElement) {

            paidMoneyElement.textContent =
                formatMoney(paidMoney);

        }


        // ========================================
        // ДОЛГ
        // ========================================

        const debt =
            totalMoney - paidMoney;


        const debtElement =
            document.getElementById(
                "student-debt-money"
            );


        if (debtElement) {

            debtElement.textContent =
                formatMoney(debt);

        }


        // ========================================
        // СПИСОК РАБОТ
        // ========================================

        studentWorksList.innerHTML = "";

        if (!works || works.length === 0) {
            studentWorksList.innerHTML = `
        <div class="no-students">
            <h3>Работ пока нет</h3>
            <p>
                Для этого студента ещё нет выполненных работ.
            </p>
        </div>
    `;
        } else {
            works.forEach(function (work) {
                // Карточка работы
                const workCard = document.createElement("div");
                workCard.className = "work-card";

                // Информация о работе
                workCard.innerHTML = `
            <div class="work-card-header">
                <strong>
                    ${work.workType || work.work_type}
                    №${work.workNumber || work.work_number}
                </strong>

                <span>
                    ${formatMoney(work.price)}
                </span>
            </div>

            <div class="work-card-info">
                <span>${work.subject}</span>

                <span>
                    ${work.hours} ч ${work.minutes} мин
                </span>
            </div>
        `;

                // Кнопка удаления
                const deleteButton = document.createElement("button");
                deleteButton.type = "button";
                deleteButton.textContent = "🗑 Удалить работу";

                deleteButton.style.marginTop = "12px";
                deleteButton.style.padding = "9px 14px";
                deleteButton.style.border = "none";
                deleteButton.style.borderRadius = "8px";
                deleteButton.style.backgroundColor = "#7f1d1d";
                deleteButton.style.color = "#ffffff";
                deleteButton.style.cursor = "pointer";

                // Удаление выбранной работы
                deleteButton.addEventListener("click", async function () {
                    const workName =
                        `${work.workType || work.work_type} №${work.workNumber || work.work_number}`;

                    const confirmed = confirm(
                        `Удалить эту работу?\n\n` +
                        `Предмет: ${work.subject}\n` +
                        `Работа: ${workName}\n` +
                        `Время: ${work.hours} ч ${work.minutes} мин\n` +
                        `Стоимость: ${formatMoney(work.price)}\n\n` +
                        `Это действие нельзя отменить.`
                    );

                    if (!confirmed) {
                        return;
                    }

                    deleteButton.disabled = true;
                    deleteButton.textContent = "Удаление...";

                    try {
                        const {error} = await db
                            .from("works")
                            .delete()
                            .eq("id", work.id)
                            .select("id")
                            .single();

                        if (error) {
                            throw error;
                        }

                        alert("Работа успешно удалена.");

                        // Повторно загружаем данные студента
                        // и обновляем время, стоимость и долг.
                        await renderStudentPage();

                    } catch (error) {
                        console.error(
                            "Ошибка удаления работы:",
                            error
                        );

                        alert(
                            "Не удалось удалить работу.\n\n" +
                            error.message
                        );

                        deleteButton.disabled = false;
                        deleteButton.textContent = "🗑 Удалить работу";
                    }
                });

                // Добавляем кнопку в карточку
                workCard.appendChild(deleteButton);

                // Добавляем карточку на страницу
                studentWorksList.appendChild(workCard);
            });
        }

        document.dispatchEvent(new CustomEvent("studycash:student-loaded", {
            detail: {student: student}
        }));

    }

    // ========================================
    // ПЕРВЫЙ ЗАПУСК
    // ====================================

    renderStudentPage().catch(showStudentLoadError);

    document.addEventListener("studycash:refresh-student", function () {
        renderStudentPage().catch(showStudentLoadError);
    });
}
