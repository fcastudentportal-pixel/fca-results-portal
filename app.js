
"use strict";

document.addEventListener("DOMContentLoaded", () => {

  /* =========================================================
     FIRST CLASS ACADEMY — STUDENT RESULTS PORTAL

     Login → Verify Student → Retrieve Official Saved Results

     Results Management is the source of truth.
     No client-side grading or result calculations.
  ========================================================= */

  const db = window.fcaSupabase;
  const $ = id => document.getElementById(id);

  const loginView = $("loginView");
  const portalView = $("portalView");
  const form = $("studentLoginForm");
  const idInput = $("studentId");
  const passInput = $("studentPassword");
  const submit = form?.querySelector('button[type="submit"]');
  const togglePassword = $("togglePassword");

  const SESSION_KEY = "fca_logged_in_student_id";
  const currentYear = new Date().getFullYear();

  const TERMS = ["Term 1", "Term 2", "Term 3"];

  const ASSESSMENT_TYPES = [
    "Continuous Assessment",
    "Mid-Term",
    "End-of-Term"
  ];

  /* =========================================================
     MESSAGES
  ========================================================= */

  function message(text, type = "error") {
    let box = $("fcaMessage");

    if (!box) {
      box = document.createElement("div");
      box.id = "fcaMessage";
      box.setAttribute("role", "status");
      box.setAttribute("aria-live", "polite");

      (form || loginView || document.body)
        .appendChild(box);
    }

    box.className = type;
    box.textContent = text;
  }

  function clearMessage() {
    $("fcaMessage")?.remove();
  }

  /* =========================================================
     VIEW CONTROL
  ========================================================= */

  function showPortal(show) {
    loginView?.classList.toggle("hidden", show);
    portalView?.classList.toggle("hidden", !show);
  }

  /* =========================================================
     PASSWORD VISIBILITY
  ========================================================= */

  if (togglePassword && passInput) {

    togglePassword.addEventListener("click", () => {

      const show = passInput.type === "password";

      passInput.type = show ? "text" : "password";

      togglePassword.classList.toggle(
        "is-visible",
        show
      );

      togglePassword.setAttribute(
        "aria-label",
        show ? "Hide password" : "Show password"
      );

      togglePassword.setAttribute(
        "aria-pressed",
        String(show)
      );

    });

  }

  /* =========================================================
     ASSESSMENT CONTROLS
  ========================================================= */

  function ensureAssessmentControls() {

    if (!form) return;

    let host = $("assessmentControls");

    if (!host) {

      host = document.createElement("div");
      host.id = "assessmentControls";

      host.style.cssText =
        "display:grid;gap:10px;margin:12px 0;text-align:left;";

      const passwordLabel = passInput?.closest("label");

      if (passwordLabel) {
        passwordLabel.insertAdjacentElement(
          "afterend",
          host
        );
      } else if (submit) {
        form.insertBefore(host, submit);
      } else {
        form.appendChild(host);
      }

    }

    const definitions = [

      {
        id: "academicYear",
        label: "Academic Year",
        values: Array.from(
          { length: Math.max(1, currentYear - 2020 + 1) },
          (_, index) => String(currentYear - index)
        ),
        defaultValue: String(currentYear)
      },

      {
        id: "assessmentTerm",
        label: "Term",
        values: TERMS,
        defaultValue: "Term 1"
      },

      {
        id: "assessmentType",
        label: "Assessment",
        values: ASSESSMENT_TYPES,
        defaultValue: "Continuous Assessment"
      }

    ];

    for (const definition of definitions) {

      let select = $(definition.id);

      if (!select) {

        const wrapper = document.createElement("label");

        wrapper.style.cssText =
          "display:grid;gap:5px;font-weight:600;";

        wrapper.htmlFor = definition.id;

        wrapper.appendChild(
          document.createTextNode(definition.label)
        );

        select = document.createElement("select");

        select.id = definition.id;
        select.name = definition.id;
        select.required = true;

        select.style.cssText =
          "width:100%;padding:10px;border:1px solid #ccc;" +
          "border-radius:6px;font:inherit;background:white;";

        wrapper.appendChild(select);
        host.appendChild(wrapper);

      }

      const existingValue = select.value;

      select.replaceChildren();

      definition.values.forEach(value => {
        select.add(new Option(value, value));
      });

      select.value = definition.values.includes(existingValue)
        ? existingValue
        : definition.defaultValue;

    }

  }

  /* =========================================================
     SELECTED ASSESSMENT
  ========================================================= */

  function getSelection() {

    const year = Number($("academicYear")?.value);
    const term = $("assessmentTerm")?.value;
    const assessmentType = $("assessmentType")?.value;

    if (
      !Number.isInteger(year) ||
      year < 2020 ||
      year > currentYear
    ) {
      throw new Error("Please select a valid academic year.");
    }

    if (!TERMS.includes(term)) {
      throw new Error("Please select a valid term.");
    }

    if (!ASSESSMENT_TYPES.includes(assessmentType)) {
      throw new Error("Please select a valid assessment.");
    }

    return {
      year,
      term,
      assessmentType
    };

  }

  /* =========================================================
     RESPONSE HELPERS
  ========================================================= */

  function normalisePayload(data) {

    let payload = data;

    if (Array.isArray(payload) && payload.length === 1) {
      payload = payload[0];
    }

    if (typeof payload === "string") {

      try {
        payload = JSON.parse(payload);
      } catch {
        throw new Error(
          "The results service returned invalid data."
        );
      }

    }

    if (!payload || typeof payload !== "object" ||
        Array.isArray(payload)) {

      throw new Error(
        "No valid results response was received."
      );

    }

    return payload;
  }

  function getResults(payload) {

    if (Array.isArray(payload.results)) {
      return payload.results;
    }

    if (Array.isArray(payload.student_results)) {
      return payload.student_results;
    }

    if (Array.isArray(payload.data)) {
      return payload.data;
    }

    return [];
  }

  function getStudent(payload) {

    return payload.student ||
      payload.student_data ||
      payload.profile ||
      null;

  }

  /* =========================================================
     FETCH OFFICIAL RESULTS
  ========================================================= */

  async function fetchResults(studentId, password, selection) {

    const { data, error } = await db.rpc(
      "fca_student_get_assessment_results",
      {
        p_student_id: studentId,
        p_access_password: password,
        p_academic_year: selection.year,
        p_term: selection.term,
        p_assessment_type: selection.assessmentType
      }
    );

    if (error) {

      console.error("FCA Supabase RPC error:", error);

      const serverMessage = String(error.message || "");

      if (/fee|payment|paid|balance/i.test(serverMessage)) {
        throw new Error(
          "Your fee payment does not meet the requirements " +
          "for this assessment. Please contact the school office."
        );
      }

      if (/release|published|available/i.test(serverMessage)) {
        throw new Error(
          "These results have not been released by the school yet."
        );
      }

      if (
        /invalid.*password|incorrect.*password|student.*not found/i
          .test(serverMessage)
      ) {
        throw new Error(
          "Student ID or Access Password is incorrect."
        );
      }

      throw new Error(
        "Unable to retrieve results. Please try again."
      );

    }

    const payload = normalisePayload(data);

    if (payload.success === false || payload.error) {

      const serverMessage = String(
        payload.message || payload.error || ""
      );

      if (/fee|payment|paid|balance/i.test(serverMessage)) {
        throw new Error(
          "Your fee payment does not meet the requirements " +
          "for this assessment. Please contact the school office."
        );
      }

      if (/release|published|not available/i.test(serverMessage)) {
        throw new Error(
          "These results have not been released by the school yet."
        );
      }

      if (/password|student.*not found|invalid.*student/i.test(serverMessage)) {
        throw new Error(
          "Student ID or Access Password is incorrect."
        );
      }

      throw new Error(
        serverMessage || "Results could not be retrieved."
      );

    }

    const student = getStudent(payload);

    if (!student) {
      throw new Error(
        "The server did not return a verified student profile."
      );
    }

    return {
      student,
      results: getResults(payload),
      payload
    };

  }

  /* =========================================================
     DISPLAY OFFICIAL SAVED RESULTS

     Display the values returned by Results Management.
     Do not calculate marks, grades or positions.
  ========================================================= */

  function displayResults(data, selection) {

    if (!portalView) {
      throw new Error(
        "The results display area is missing from index.html."
      );
    }

    const { student, results } = data;

    portalView.replaceChildren();

    const heading = document.createElement("div");

    heading.className = "card";
    heading.style.cssText = "padding:20px;margin-bottom:18px;";

    const title = document.createElement("h2");
    title.textContent = "Student Results";

    const studentName = document.createElement("p");

    studentName.textContent =
      student.full_name ||
      student.name ||
      student.student_name ||
      "Student";

    const details = document.createElement("p");

    details.className = "muted";

    details.textContent =
      `${student.student_id || student.student_number || ""} · ` +
      `${selection.year} · ${selection.term} · ` +
      `${selection.assessmentType}`;

    heading.append(title, studentName, details);

    portalView.appendChild(heading);

    if (!results.length) {

      const empty = document.createElement("div");

      empty.className = "card";
      empty.style.padding = "20px";

      empty.textContent =
        "No saved results were found for this assessment.";

      portalView.appendChild(empty);

      return;

    }

    const section = document.createElement("div");

    section.className = "card";
    section.style.cssText = "padding:18px;";

    const sectionTitle = document.createElement("h3");

    sectionTitle.textContent = "Saved Subject Results";

    section.appendChild(sectionTitle);

    const tableWrap = document.createElement("div");

    tableWrap.style.overflowX = "auto";

    const table = document.createElement("table");

    table.style.minWidth = "600px";

    const thead = document.createElement("thead");
    const headerRow = document.createElement("tr");

    [
      "Subject",
      "Saved Mark",
      "Saved Grade",
      "Teacher's Remark",
      "Paper Marks"
    ].forEach(label => {

      const th = document.createElement("th");
      th.textContent = label;

      headerRow.appendChild(th);

    });

    thead.appendChild(headerRow);

    const tbody = document.createElement("tbody");

    results.forEach(result => {

      const row = document.createElement("tr");

      const subject = document.createElement("td");
      subject.textContent =
        result.subject ||
        result.subject_name ||
        "—";

      const mark = document.createElement("td");
      mark.textContent = result.mark ?? "—";

      const grade = document.createElement("td");
      grade.textContent = result.grade ?? "—";

      const remark = document.createElement("td");
      remark.textContent =
        result.teacher_remark ??
        result.remark ??
        "—";

      const paperMarks = document.createElement("td");

      const papers = result.paper_marks;

      if (papers === null || papers === undefined || papers === "") {
        paperMarks.textContent = "—";
      } else if (typeof papers === "object") {
        paperMarks.textContent = JSON.stringify(papers);
      } else {
        paperMarks.textContent = String(papers);
      }

      row.append(
        subject,
        mark,
        grade,
        remark,
        paperMarks
      );

      tbody.appendChild(row);

    });

    table.append(thead, tbody);
    tableWrap.appendChild(table);
    section.appendChild(tableWrap);

    portalView.appendChild(section);

  }

  /* =========================================================
     DATABASE CONNECTION
  ========================================================= */

  if (!db) {

    message(
      "Database connection is unavailable. " +
      "Check config.js and your internet connection."
    );

    if (submit) submit.disabled = true;

    return;

  }

  if (!form || !idInput || !passInput || !portalView) {

    console.error(
      "FCA portal: Required HTML elements are missing."
    );

    return;

  }

  ensureAssessmentControls();

  /* =========================================================
     STUDENT LOGIN
  ========================================================= */

  form.addEventListener("submit", async event => {

    event.preventDefault();

    clearMessage();

    const studentId = idInput.value.trim();
    const password = passInput.value;

    if (!studentId || !password) {

      message(
        "Enter your Student ID and Access Password."
      );

      return;

    }

    let selection;

    try {

      selection = getSelection();

    } catch (error) {

      message(error.message);
      return;

    }

    const oldText = submit?.textContent || "View Results";

    if (submit) {

      submit.disabled = true;
      submit.textContent = "Checking...";

    }

    try {

      const data = await fetchResults(
        studentId,
        password,
        selection
      );

      displayResults(data, selection);

      sessionStorage.setItem(
        SESSION_KEY,
        studentId
      );

      passInput.value = "";

      showPortal(true);

      window.scrollTo({
        top: 0,
        behavior: "smooth"
      });

    } catch (error) {

      console.error("FCA results lookup:", error);

      showPortal(false);

      message(
        error?.message ||
        "Unable to load results. Please try again."
      );

    } finally {

      if (submit) {

        submit.disabled = false;
        submit.textContent = oldText;

      }

    }

  });

  /* =========================================================
     BACK TO LOGIN
  ========================================================= */

  const logoutButton = document.createElement("button");

  logoutButton.type = "button";
  logoutButton.className = "secondary";
  logoutButton.textContent = "Back to Login";

  logoutButton.style.marginTop = "18px";

  logoutButton.addEventListener("click", () => {

    sessionStorage.removeItem(SESSION_KEY);

    idInput.value = "";
    passInput.value = "";

    portalView.replaceChildren();

    clearMessage();

    showPortal(false);

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });

  });

  portalView.appendChild(logoutButton);

  /* =========================================================
     START IN LOGIN VIEW
  ========================================================= */

  sessionStorage.removeItem(SESSION_KEY);

  showPortal(false);

});
