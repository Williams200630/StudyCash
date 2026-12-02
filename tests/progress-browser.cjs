// Uses only local files and a fake Supabase client. Never contacts production.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const {chromium} = require("playwright");

async function main() {
    const browser = await chromium.launch({channel: "chrome", headless: true});
    try {
        const page = await browser.newPage({viewport: {width: 1280, height: 1000}});
        const errors = [];
        page.on("pageerror", error => errors.push(error.message));
        await page.addInitScript(() => {
            const data = window.testData = {
                students: [{id: 1, name: "Первый"}, {id: 2, name: "Второй"}],
                subjects: [{id: 1, name: "Базы данных", aliases: []}, {id: 2, name: "Экология", aliases: []}],
                student_subjects: [{id: 1, student_id: 1, subject_id: 1, hidden: false}, {id: 2, student_id: 2, subject_id: 1, hidden: false}],
                student_labs: [{id: 1, student_subject_id: 1, number: 4, manual_completed: null, hidden: false},
                    {id: 2, student_subject_id: 2, number: 1, manual_completed: true, hidden: false}],
                works: [{id: 1, student_id: 1, subject: "Базы данных", work_type: "Лабораторная работа", work_number: "4.1", hours: 1, minutes: 0, total_minutes: 60, price: 500}],
                payments: [{id: 1, student_id: 1, amount: 100}]
            };
            function client() {
                return {from(table) {
                    let operation = "read", payload, conflict;
                    let single = false;
                    const filters = [];
                    const query = {
                        select() {return this;},
                        eq(key, value) {filters.push([key, value]); return this;},
                        order() {return this;}, limit() {return this;},
                        single() {single = true; return this;},
                        insert(value) {operation = "insert"; payload = value; return this;},
                        upsert(value, options) {operation = "upsert"; payload = value; conflict = options.onConflict.split(","); return this;},
                        update(value) {operation = "update"; payload = value; return this;},
                        delete() {operation = "delete"; return this;},
                        async then(resolve, reject) {
                            try {
                                if (window.testFailureTable === table) return resolve({data: null, error: {code: "PGRST205", message: "Missing table"}});
                                const matches = row => filters.every(([key, value]) => String(row[key]) === String(value));
                                let result;
                                if (table === "student_lab_progress") {
                                    result = data.student_labs.map(lab => {
                                        const assignment = data.student_subjects.find(item => item.id === lab.student_subject_id);
                                        const subject = data.subjects.find(item => item.id === assignment.subject_id);
                                        const count = data.works.filter(work => work.student_id === assignment.student_id && work.subject === subject.name &&
                                            window.StudyProgress.parseLabNumbers(work.work_number).includes(lab.number)).length;
                                        return {...lab, student_id: assignment.student_id, subject_id: subject.id,
                                            history_count: count, completed: lab.manual_completed ?? count > 0};
                                    }).filter(matches).sort((a, b) => a.number - b.number);
                                } else if (operation === "insert" || operation === "upsert") {
                                    result = (Array.isArray(payload) ? payload : [payload]).map(value => {
                                        let row = operation === "upsert" && data[table].find(item => conflict.every(key => item[key] === value[key]));
                                        if (row) Object.assign(row, value);
                                        else {
                                            row = {id: Math.max(0, ...data[table].map(item => item.id)) + 1,
                                                ...(table === "student_labs" ? {hidden: false, manual_completed: null} : {}), ...value};
                                            data[table].push(row);
                                        }
                                        return row;
                                    });
                                } else {
                                    result = data[table].filter(matches);
                                    if (operation === "update") result.forEach(row => Object.assign(row, payload));
                                    if (operation === "delete") data[table] = data[table].filter(row => !matches(row));
                                }
                                return resolve({data: single ? result[0] : structuredClone(result), error: null});
                            } catch (error) {return reject(error);}
                        }
                    };
                    return query;
                }};
            }
            window.supabase = {createClient: client};
        });
        await page.route("**/*", async route => {
            const url = new URL(route.request().url());
            if (url.hostname === "cdn.jsdelivr.net") return route.fulfill({contentType: "application/javascript", body: "/* offline Supabase test double */"});
            const filename = path.join(__dirname, "..", decodeURIComponent(url.pathname).replace(/^\//, ""));
            if (!fs.existsSync(filename) || fs.statSync(filename).isDirectory()) return route.fulfill({status: 404, body: ""});
            const ext = path.extname(filename);
            return route.fulfill({contentType: ext === ".html" ? "text/html; charset=utf-8" : ext === ".js" ? "application/javascript; charset=utf-8" : ext === ".css" ? "text/css" : "application/octet-stream", body: fs.readFileSync(filename)});
        });
        await page.goto("https://studycash.test/student.html?name=Первый");
        await page.waitForFunction(() => document.getElementById("progress-total").textContent.includes("100%"));
        assert.equal(await page.locator("#student-title").textContent(), "Первый");
        assert.equal(await page.locator(".progress-subject").count(), 2);
        assert.equal(await page.locator("#student-history-panel").isVisible(), false);
        const dbCard = page.locator(".progress-subject").filter({has: page.locator("summary", {hasText: "Базы данных"})});
        await dbCard.locator("input").fill("1–4");
        await dbCard.getByRole("button", {name: "+ Добавить", exact: true}).click();
        await page.waitForFunction(() => document.getElementById("progress-total").textContent.includes("25%"));
        assert.equal(await page.locator(".progress-lab").count(), 4);
        await page.getByRole("button", {name: "Лабораторная №1: не сделана. Переключить статус", exact: true}).click();
        await page.waitForFunction(() => document.getElementById("progress-total").textContent.includes("50%"));
        assert.equal(await page.locator("#student-total-money").textContent(), "500,00 ₽");
        assert.equal(await page.locator("#student-debt-money").textContent(), "400,00 ₽");
        await page.getByRole("button", {name: "По истории", exact: true}).click();
        await page.waitForFunction(() => document.getElementById("progress-total").textContent.includes("25%"));
        await page.locator("#progress-search").fill("экология");
        assert.equal(await page.locator(".progress-subject").count(), 1);
        await page.locator(".progress-subject summary").click();
        await page.getByRole("button", {name: "+ Настроить предмет"}).click();
        await page.getByPlaceholder("1–4 или 1, 3, 5").fill("1,3,5");
        await page.getByRole("button", {name: "+ Добавить", exact: true}).click();
        await page.waitForFunction(() => document.querySelectorAll(".progress-lab").length === 3);
        await page.locator("#progress-search").fill("");
        await page.locator(".progress-catalog > summary").click();
        await page.locator("#progress-subject-name").fill("Компьютерные сети");
        await page.getByRole("button", {name: "+ Добавить предмет", exact: true}).click();
        await page.waitForFunction(() => document.querySelectorAll(".progress-subject").length === 3);
        page.on("dialog", dialog => dialog.accept());
        await dbCard.getByRole("button", {name: "Убрать у этого студента", exact: true}).click();
        await page.waitForFunction(() => document.querySelectorAll(".progress-subject").length === 2);
        assert.equal(await dbCard.count(), 0);
        assert.match(await page.locator("#progress-total").textContent(), /^0%/);
        assert.equal(await page.locator("#student-total-money").textContent(), "500,00 ₽");
        assert.equal(await page.evaluate(() => window.testData.student_subjects.find(item => item.student_id === 2).hidden), false);
        await page.evaluate(() => document.dispatchEvent(new CustomEvent("studycash:student-loaded", {detail: {student: {id: 2, name: "Второй"}}})));
        await page.waitForFunction(() => document.getElementById("progress-total").textContent.includes("100%"));
        assert.equal(await dbCard.count(), 1, "subject remains on other student's page");
        await page.evaluate(() => document.dispatchEvent(new CustomEvent("studycash:student-loaded", {detail: {student: {id: 1, name: "Первый"}}})));
        await page.waitForFunction(() => document.querySelectorAll(".progress-subject").length === 2);
        await page.locator("#progress-show-hidden").check();
        assert.equal(await dbCard.count(), 1);
        if (!(await dbCard.evaluate(card => card.open))) await dbCard.locator("summary").click();
        await dbCard.getByRole("button", {name: "Вернуть предмет", exact: true}).click();
        await page.waitForFunction(() => !window.testData.student_subjects.find(item => item.student_id === 1 && item.subject_id === 1).hidden);
        await page.locator("#progress-show-hidden").uncheck();
        await page.locator(".progress-lab").filter({hasText: "Лабораторная №3"}).first().getByRole("button", {name: "Убрать", exact: true}).click();
        await page.waitForFunction(() => document.getElementById("progress-message").textContent === "Сохранено.");
        await page.screenshot({path: path.join(os.tmpdir(), "studycash-progress-desktop.png"), fullPage: true});
        await page.setViewportSize({width: 390, height: 844});
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "mobile has no horizontal overflow");
        await page.screenshot({path: path.join(os.tmpdir(), "studycash-progress-mobile.png"), fullPage: true});
        await page.getByRole("tab", {name: "История", exact: true}).click();
        assert.equal(await page.locator("#student-history-panel").isVisible(), true);
        assert.match(await page.locator("#student-works-list").textContent(), /4\.1/);
        await page.getByRole("button", {name: "🗑 Удалить работу", exact: true}).click();
        await page.waitForFunction(() => document.getElementById("student-works-count").textContent === "0");
        await page.waitForFunction(() => document.getElementById("progress-total").textContent.includes("0%"));
        assert.equal(await page.locator("#student-debt-money").textContent(), "-100,00 ₽");
        await page.goto("https://studycash.test/add-work.html");
        await page.waitForFunction(() => document.getElementById("subject").options.length === 3);
        assert.deepEqual(await page.locator("#subject option").allTextContents(), ["Выберите предмет", "Базы данных", "Экология"]);
        await page.addInitScript(() => {window.testFailureTable = "subjects";});
        await page.goto("https://studycash.test/student.html?name=Первый");
        await page.waitForFunction(() => document.getElementById("progress-message").textContent.includes("миграцию"));
        assert.equal(await page.locator("#progress-total").textContent(), "Прогресс недоступен");
        await page.getByRole("tab", {name: "История", exact: true}).click();
        assert.match(await page.locator("#student-works-list").textContent(), /4\.1/, "history remains available without migration");
        await page.goto("https://studycash.test/student.html");
        await page.waitForFunction(() => document.getElementById("progress-message").textContent.includes("Не указано имя студента"));
        assert.deepEqual(errors, []);
        console.log("PASS: student load, tabs, batch labs, manual marks, history reset, search, assignment, catalog, removal, history deletion, totals, mobile layout, shared work-form catalog, missing migration, missing student");
        console.log("Screenshots:", path.join(os.tmpdir(), "studycash-progress-desktop.png"), path.join(os.tmpdir(), "studycash-progress-mobile.png"));
    } finally {await browser.close();}
}
main().catch(error => {console.error(error); process.exitCode = 1;});
