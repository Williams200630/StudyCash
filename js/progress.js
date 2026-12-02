/* Student progress is stored separately from financial history. */
(function (root) {
    "use strict";

    function parseLabNumbers(value) {
        const cleaned = String(value).replace(/[№\s]/g, "").replace(/[–—]/g, "-");
        if (!cleaned) throw new Error("Укажи номера: например, 1–4 или 1, 3, 5.");
        const numbers = new Set();
        for (const token of cleaned.split(/[,;]/)) {
            if (/^\d{1,6}(\.\d+)?$/.test(token)) {
                const number = Number(token.split(".")[0]);
                if (number < 1) throw new Error("Номер должен быть больше нуля.");
                numbers.add(number);
            } else if (/^\d{1,6}-\d{1,6}$/.test(token)) {
                const [start, end] = token.split("-").map(Number);
                if (start < 1 || end < start || end - start >= 500) {
                    throw new Error("Укажи диапазон по возрастанию, не более 500 работ.");
                }
                for (let number = start; number <= end; number++) numbers.add(number);
            } else {
                throw new Error("Неверные номера. Пример: 1–4, 6, 8. Части 4.1 и 4.2 относятся к №4.");
            }
            if (numbers.size > 500) throw new Error("За один раз можно добавить не более 500 работ.");
        }
        return [...numbers].sort((a, b) => a - b);
    }

    function summarize(labs) {
        const visible = labs.filter(lab => !lab.hidden);
        const completed = visible.filter(lab => lab.completed).length;
        return {total: visible.length, completed, percent: visible.length ? Math.round(completed / visible.length * 100) : 0};
    }

    const model = {parseLabNumbers, summarize};
    if (typeof module !== "undefined" && module.exports) module.exports = model;
    root.StudyProgress = model;
    if (typeof document === "undefined") return;

    const panel = document.getElementById("student-progress-panel");
    const subjectSelect = document.getElementById("subject");

    function node(tag, className, text) {
        const result = document.createElement(tag);
        if (className) result.className = className;
        if (text !== undefined) result.textContent = text;
        return result;
    }

    function button(text, onClick, className = "progress-button") {
        const result = node("button", className, text);
        result.type = "button";
        result.addEventListener("click", onClick);
        return result;
    }

    async function checked(query) {
        const {data, error} = await query;
        if (error) throw error;
        return data;
    }

    function describeError(error) {
        if (error.code === "PGRST204" || error.code === "42703") {
            return "Для удаления предмета только у этого студента выполни 20261202_hide_student_subject.sql в Supabase SQL Editor.";
        }
        if (error.code === "23503" || error.message?.includes("Предмет используется в истории")) {
            return "Предмет используется студентами. Чтобы убрать его только у текущего студента, нажми «Убрать у этого студента» в карточке предмета. Из общего справочника можно удалить только неиспользуемый предмет.";
        }
        if (["42P01", "PGRST205", "PGRST202"].includes(error.code)) {
            return "Прогресс пока не подключён к базе. Выполни миграцию 20261202_student_progress.sql в Supabase SQL Editor. История работ доступна во вкладке «История».";
        }
        return error.message || "Не удалось связаться с базой. Проверь интернет и повтори попытку.";
    }

    // Both the work form and student page use the same catalog.
    if (subjectSelect) {
        document.addEventListener("DOMContentLoaded", async () => {
            try {
                const subjects = await checked(db.from("subjects").select("id, name").order("name"));
                const selected = subjectSelect.value;
                const placeholder = node("option", "", "Выберите предмет");
                placeholder.value = "";
                subjectSelect.replaceChildren(placeholder);
                for (const subject of subjects) {
                    const option = node("option", "", subject.name);
                    option.value = subject.name;
                    subjectSelect.appendChild(option);
                }
                subjectSelect.value = selected;
            } catch (error) {
                // Keep the existing options usable until the migration is installed.
                const note = node("p", "progress-note", describeError(error));
                subjectSelect.after(note);
            }
        });
    }
    if (!panel) return;

    const list = document.getElementById("progress-subjects");
    const search = document.getElementById("progress-search");
    const showHidden = document.getElementById("progress-show-hidden");
    const message = document.getElementById("progress-message");
    const catalogList = document.getElementById("progress-catalog-list");
    let student = null;
    let subjects = [];
    let assignments = [];
    let labs = [];
    let busy = false;
    let loading = false;
    let revision = 0;
    let initialized = false;
    const expanded = new Set();

    function tell(text, error = false) {
        message.textContent = text;
        message.className = error ? "progress-message progress-error" : "progress-message";
        message.setAttribute("role", error ? "alert" : "status");
    }

    function loadFailed(error) {
        tell(describeError(error), true);
        if (!initialized) {
            document.getElementById("progress-total").textContent = "Прогресс недоступен";
            list.replaceChildren();
        }
    }

    async function mutate(action) {
        if (busy || loading || !student) return;
        busy = true;
        panel.setAttribute("aria-busy", "true");
        panel.querySelectorAll("button, input").forEach(control => { control.disabled = true; });
        tell("Сохраняем...");
        try {
            await action();
            await load();
            tell("Сохранено.");
        } catch (error) {
            tell(describeError(error), true);
        } finally {
            busy = false;
            panel.removeAttribute("aria-busy");
            panel.querySelectorAll("button, input").forEach(control => { control.disabled = false; });
        }
    }

    async function load() {
        if (!student) return;
        const currentRevision = ++revision;
        loading = true;
        try {
            const results = await Promise.all([
                checked(db.from("subjects").select("*").order("name")),
                checked(db.from("student_subjects").select("*").eq("student_id", student.id)),
                checked(db.from("student_lab_progress").select("*").eq("student_id", student.id).order("number"))
            ]);
            if (currentRevision !== revision) return;
            [subjects, assignments, labs] = results;
            if (!initialized) {
                assignments.forEach(assignment => expanded.add(String(assignment.subject_id)));
                initialized = true;
            }
            render();
            tell("");
        } finally {
            if (currentRevision === revision) loading = false;
        }
    }

    async function assign(subjectId) {
        return checked(db.from("student_subjects").upsert({student_id: student.id, subject_id: subjectId, hidden: false}, {
            onConflict: "student_id,subject_id"
        }).select().single());
    }

    function render() {
        const hiddenIds = new Set(assignments.filter(item => item.hidden).map(item => String(item.subject_id)));
        const totals = summarize(labs.filter(lab => !hiddenIds.has(String(lab.subject_id))));
        document.getElementById("progress-total").textContent =
            `${totals.percent}% · ${totals.completed} из ${totals.total} выполнено`;
        const meter = document.getElementById("progress-meter");
        meter.value = totals.percent;
        meter.textContent = `${totals.percent}%`;
        list.replaceChildren();
        const filtered = subjects.filter(subject => (showHidden.checked || !hiddenIds.has(String(subject.id))) &&
            subject.name.toLocaleLowerCase("ru").includes(search.value.trim().toLocaleLowerCase("ru")));
        if (!filtered.length) list.appendChild(node("p", "progress-note", "Предметы не найдены. Можно добавить новый в справочнике ниже."));
        for (const subject of filtered) renderSubject(subject);
        renderCatalog();
    }

    function renderSubject(subject) {
        const assignment = assignments.find(item => String(item.subject_id) === String(subject.id));
        const subjectLabs = labs.filter(lab => String(lab.subject_id) === String(subject.id) && !lab.hidden);
        const totals = summarize(subjectLabs);
        const card = node("details", "progress-subject");
        card.open = expanded.has(String(subject.id));
        card.addEventListener("toggle", () => {
            if (card.open) expanded.add(String(subject.id));
            else expanded.delete(String(subject.id));
        });
        const summary = node("summary", "progress-subject-heading");
        summary.append(node("span", "", subject.name), node("span", "progress-count",
            assignment?.hidden ? "Убран у студента" : totals.total ? `${totals.completed} из ${totals.total}` : assignment ? "Нет лабораторных" : "Не начат"));
        card.appendChild(summary);
        const body = node("div", "progress-subject-body");
        if (assignment?.hidden) {
            body.append(node("p", "progress-note", "Предмет убран только у этого студента. Его лабораторные сохранены и не входят в процент выполнения."),
                button("Вернуть предмет", () => mutate(() => assign(subject.id))));
        } else if (!assignment) {
            body.append(node("p", "progress-note", "Предмет пока не назначен этому студенту."),
                button("+ Настроить предмет", () => mutate(async () => {
                    await assign(subject.id);
                    expanded.add(String(subject.id));
                })));
        } else {
            if (!subjectLabs.length) body.appendChild(node("p", "progress-note", "Добавь номера лабораторных, которые нужно выполнить."));
            const rows = node("ul", "progress-labs");
            for (const lab of subjectLabs) rows.appendChild(renderLab(lab));
            body.appendChild(rows);
            const form = node("form", "progress-add-labs");
            const label = node("label", "", "Номера лабораторных");
            const input = node("input");
            input.type = "text";
            input.placeholder = "1–4 или 1, 3, 5";
            input.required = true;
            input.maxLength = 2000;
            label.appendChild(input);
            const submit = node("button", "progress-button", "+ Добавить");
            submit.type = "submit";
            form.append(label, submit);
            form.addEventListener("submit", event => {
                event.preventDefault();
                let numbers;
                try { numbers = parseLabNumbers(input.value); }
                catch (error) { tell(error.message, true); return; }
                mutate(async () => {
                    // Existing manual marks must survive a repeated batch addition.
                    const missing = numbers.filter(number => !subjectLabs.some(lab => lab.number === number));
                    if (missing.length) await checked(db.from("student_labs").upsert(
                        missing.map(number => ({student_subject_id: assignment.id, number, hidden: false})),
                        {onConflict: "student_subject_id,number"}
                    ));
                });
            });
            body.appendChild(form);
        }
        if (!assignment?.hidden) body.appendChild(button("Убрать у этого студента", () => {
            if (!confirm(`Убрать «${subject.name}» только у студента «${student.name}»? У остальных студентов предмет останется. История и суммы сохранятся.`)) return;
            mutate(() => checked(db.from("student_subjects").upsert({
                student_id: student.id, subject_id: subject.id, hidden: true
            }, {onConflict: "student_id,subject_id"}).select().single()));
        }, "progress-button progress-danger"));
        card.appendChild(body);
        list.appendChild(card);
    }

    function renderLab(lab) {
        const row = node("li", "progress-lab");
        const toggle = button(lab.completed ? "✓" : "✕", () => mutate(() => checked(
            db.from("student_labs").update({manual_completed: !lab.completed}).eq("id", lab.id).select().single()
        )), `progress-toggle ${lab.completed ? "is-complete" : "is-incomplete"}`);
        toggle.setAttribute("aria-pressed", String(lab.completed));
        toggle.setAttribute("aria-label", `Лабораторная №${lab.number}: ${lab.completed ? "сделана" : "не сделана"}. Переключить статус`);
        const info = node("div", "progress-lab-info");
        info.append(node("strong", "", `Лабораторная №${lab.number}`),
            node("span", "", lab.completed ? "Сделана" : "Не сделана"));
        if (lab.manual_completed !== null) {
            info.appendChild(node("small", "", "Отмечено вручную"));
        }
        if (lab.history_count > 0) {
            info.appendChild(node("small", "", `Записей в истории: ${lab.history_count}`));
        }
        const actions = node("div", "progress-lab-actions");
        if (lab.manual_completed !== null) actions.appendChild(button("По истории", () => mutate(() => checked(
            db.from("student_labs").update({manual_completed: null}).eq("id", lab.id).select().single()
        )), "progress-button progress-muted"));
        actions.appendChild(button("Номер", () => {
            const value = prompt("Новый номер лабораторной (целое число). История работ останется без изменений.", String(lab.number));
            if (value === null) return;
            if (!/^[1-9]\d{0,5}$/.test(value.trim())) { tell("Номер — целое число от 1 до 999999.", true); return; }
            mutate(() => checked(db.rpc("study_rename_lab", {target_id: lab.id, new_number: Number(value)})));
        }, "progress-button progress-muted"));
        actions.appendChild(button("Убрать", () => {
            if (!confirm(`Убрать лабораторную №${lab.number} из прогресса? История, суммы и оплаты сохранятся.`)) return;
            mutate(() => checked(db.from("student_labs").update({hidden: true}).eq("id", lab.id).select().single()));
        }, "progress-button progress-danger"));
        row.append(toggle, info, actions);
        return row;
    }

    function renderCatalog() {
        catalogList.replaceChildren();
        for (const subject of subjects) {
            const row = node("div", "progress-catalog-row");
            row.appendChild(node("span", "", subject.name));
            const actions = node("div", "progress-lab-actions");
            actions.appendChild(button("Переименовать", () => {
                const name = prompt("Название предмета (общее для всех студентов):", subject.name);
                if (name === null) return;
                if (!name.trim() || name.trim().length > 120) { tell("Название должно содержать от 1 до 120 символов.", true); return; }
                mutate(() => checked(db.rpc("study_rename_subject", {target_id: subject.id, new_name: name.trim()})));
            }, "progress-button progress-muted"));
            actions.appendChild(button("Удалить у всех", () => {
                if (!confirm(`Удалить «${subject.name}» из общего справочника? Можно удалить только неиспользуемый предмет.`)) return;
                mutate(() => checked(db.from("subjects").delete().eq("id", subject.id).select().single()));
            }, "progress-button progress-danger"));
            row.appendChild(actions);
            catalogList.appendChild(row);
        }
    }

    document.getElementById("progress-new-subject").addEventListener("submit", event => {
        event.preventDefault();
        const input = document.getElementById("progress-subject-name");
        const name = input.value.trim();
        if (!name) return;
        mutate(async () => {
            const duplicate = subjects.some(subject => subject.name.toLocaleLowerCase("ru") === name.toLocaleLowerCase("ru") ||
                (subject.aliases || []).includes(name.toLocaleLowerCase("ru")));
            if (duplicate) throw new Error("Предмет с таким названием уже существует.");
            await checked(db.from("subjects").insert({name}));
            input.value = "";
        });
    });
    search.addEventListener("input", render);
    showHidden.addEventListener("change", render);
    document.getElementById("progress-refresh").addEventListener("click", () => {
        document.dispatchEvent(new CustomEvent("studycash:refresh-student"));
    });

    for (const tab of document.querySelectorAll("[data-student-tab]")) {
        tab.addEventListener("click", () => {
            for (const item of document.querySelectorAll("[data-student-tab]")) {
                const active = item === tab;
                item.setAttribute("aria-selected", String(active));
                document.getElementById(item.getAttribute("aria-controls")).hidden = !active;
            }
        });
    }

    document.addEventListener("studycash:student-loaded", event => {
        student = event.detail.student;
        load().catch(loadFailed);
    });
    document.addEventListener("studycash:student-load-error", event => loadFailed(event.detail));
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden && !busy && !loading) document.dispatchEvent(new CustomEvent("studycash:refresh-student"));
    });
    // Refresh from Supabase on the other device without interrupting editing.
    setInterval(() => {
        if (student && !document.hidden && !busy && !loading && !panel.contains(document.activeElement)) {
            load().catch(loadFailed);
        }
    }, 30000);
})(typeof globalThis !== "undefined" ? globalThis : this);
