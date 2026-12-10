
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
  const form = $("studentLoginForm");
  const idInput = $("studentId");
  const passInput = $("studentPassword");
  const submit = form?.querySelector('button[type="submit"]');
  const togglePassword = $("togglePassword");

  const SESSION_KEY = "fca_logged_in_student_id";

  const FIRST_YEAR = 2026;
  const currentYear = Math.max(
    FIRST_YEAR,
    new Date().getFullYear()
  );

  const TERMS = [
    "Term 1",
    "Term 2",
    "Term 3"
  ];

  const ASSESSMENT_TYPES = [
    "End-of-Term",
    "Mid-Term",
    "Continuous Assessment"
  ];

  let portalView = $("portalView");

  /* =========================================================
     CREATE RESULTS VIEW IF MISSING
  ========================================================= */

  if (!portalView && loginView) {

    portalView = document.createElement("section");
    portalView.id = "portalView";
    portalView.className = "hidden";

    loginView.insertAdjacentElement(
      "afterend",
      portalView
    );

  }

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
     ACADEMIC YEAR, TERM AND ASSESSMENT
  ========================================================= */

  function populateSelect(id, values, defaultValue) {

    const select = $(id);

    if (!select) {
      throw new Error(
        `The ${id} dropdown is missing from index.html.`
      );
    }

    const previousValue = select.value;

    select.replaceChildren();

    values.forEach(value => {

      const option = document.createElement("option");

      option.value = String(value);
      option.textContent = String(value);

      select.appendChild(option);

    });

    select.value = values.includes(previousValue)
      ? previousValue
      : String(defaultValue);

    select.required = true;

  }

  function setupAssessmentControls() {

    const years = [];

    for (let year = FIRST_YEAR; year <= currentYear; year++) {
      years.push(String(year));
    }

    populateSelect(
      "academicYear",
      years,
      String(FIRST_YEAR)
    );

    populateSelect(
      "assessmentTerm",
      TERMS,
      "Term 1"
    );

    populateSelect(
      "assessmentType",
      ASSESSMENT_TYPES,
      "End-of-Term"
    );

  }

  /* =========================================================
     GET SELECTED ASSESSMENT
  ========================================================= */

  function getSelection() {

    const year = Number($("academicYear")?.value);
    const term = $("assessmentTerm")?.value;
    const assessmentType = $("assessmentType")?.value;

    if (
      !Number.isInteger(year) ||
      year < FIRST_YEAR ||
      year > currentYear
    ) {
      throw new Error(
        "Please select a valid academic year."
      );
    }

    if (!TERMS.includes(term)) {
      throw new Error(
        "Please select a valid term."
      );
    }

    if (!ASSESSMENT_TYPES.includes(assessmentType)) {
      throw new Error(
        "Please select a valid assessment."
      );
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

    if (
      !payload ||
      typeof payload !== "object" ||
      Array.isArray(payload)
    ) {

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

    return (
      payload.student ||
      payload.student_data ||
      payload.profile ||
      null
    );

  }

  /* =========================================================
     SERVER ERROR HANDLING
  ========================================================= */

  function friendlyError(serverMessage) {

    const text = String(serverMessage || "");

    if (/fee|payment|paid|balance/i.test(text)) {

      return (
        "Your fee payment does not meet the requirements " +
        "for this assessment. Please contact the school office."
      );

    }

    if (/release|published|not available/i.test(text)) {

      return (
        "These results have not been released by the school yet."
      );

    }

    if (
      /invalid.*password|incorrect.*password|student.*not found/i
        .test(text)
    ) {

      return (
        "Student ID or Access Password is incorrect."
      );

    }

    return "Unable to retrieve results. Please try again.";

  }

  /* =========================================================
     FETCH OFFICIAL SAVED RESULTS
  ========================================================= */

  async function fetchResults(
    studentId,
    password,
    selection
  ) {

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

      console.error(
        "FCA Supabase RPC error:",
        error
      );

      throw new Error(
        friendlyError(error.message)
      );

    }

    const payload = normalisePayload(data);

    if (payload.success === false || payload.error) {

      throw new Error(
        friendlyError(
          payload.message || payload.error
        )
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
      results: getResults(payload)
    };

  }

  /* =========================================================
     CREATE RESULTS TABLE
  ========================================================= */

  function createResultsTable(results) {

    const wrapper = document.createElement("div");

    wrapper.style.cssText = [
      "width:100%",
      "overflow-x:auto",
      "-webkit-overflow-scrolling:touch"
    ].join(";");

    const table = document.createElement("table");

    table.style.cssText = [
      "width:100%",
      "min-width:650px",
      "border-collapse:collapse",
      "font-size:14px"
    ].join(";");

    const headings = [
      "Subject",
      "Saved Mark",
      "Saved Grade",
      "Teacher's Remark",
      "Paper Marks"
    ];

    const thead = document.createElement("thead");
    const headingRow = document.createElement("tr");

    headings.forEach(label => {

      const th = document.createElement("th");

      th.textContent = label;

      th.style.cssText = [
        "background:#650d22",
        "color:white",
        "padding:13px 10px",
        "text-align:left",
        "white-space:nowrap"
      ].join(";");

      headingRow.appendChild(th);

    });

    thead.appendChild(headingRow);

    const tbody = document.createElement("tbody");

    results.forEach((result, index) => {

      const row = document.createElement("tr");

      if (index % 2 === 1) {
        row.style.background = "#f8f6f3";
      }

      const values = [

        result.subject ||
          result.subject_name ||
          "—",

        result.mark ?? "—",

        result.grade ?? "—",

        result.teacher_remark ??
          result.remark ??
          "—",

        result.paper_marks === null ||
        result.paper_marks === undefined ||
        result.paper_marks === ""
          ? "—"
          : typeof result.paper_marks === "object"
            ? JSON.stringify(result.paper_marks)
            : String(result.paper_marks)

      ];

      values.forEach(value => {

        const td = document.createElement("td");

        td.textContent = String(value);

        td.style.cssText = [
          "padding:12px 10px",
          "border-bottom:1px solid #e5e0d9",
          "vertical-align:top"
        ].join(";");

        row.appendChild(td);

      });

      tbody.appendChild(row);

    });

    table.append(thead, tbody);
    wrapper.appendChild(table);

    return wrapper;

  }

  /* =========================================================
     DISPLAY OFFICIAL RESULTS
  ========================================================= */

  function displayResults(data, selection) {

    if (!portalView) {

      throw new Error(
        "The results display area is missing."
      );

    }

    const { student, results } = data;

    portalView.replaceChildren();

    /* Student information */

    const heading = document.createElement("div");

    heading.className = "card";
    heading.style.cssText =
      "padding:22px;margin-bottom:18px;";

    const title = document.createElement("h2");

    title.textContent = "Student Results";

    title.style.cssText =
      "font-family:Georgia,serif;margin-top:0;";

    const studentName = document.createElement("h3");

    studentName.textContent =
      student.full_name ||
      student.name ||
      student.student_name ||
      "Student";

    const details = document.createElement("p");

    details.className = "muted";

    details.textContent =
      `${student.student_id || student.student_number || ""} | ` +
      `${selection.year} | ${selection.term} | ` +
      `${selection.assessmentType}`;

    heading.append(
      title,
      studentName,
      details
    );

    portalView.appendChild(heading);

    /* Results section */

    const section = document.createElement("div");

    section.className = "card";
    section.style.cssText = "padding:20px;";

    const sectionTitle = document.createElement("h3");

    sectionTitle.textContent = "Saved Subject Results";

    sectionTitle.style.marginTop = "0";

    section.appendChild(sectionTitle);

    if (!results.length) {

      const empty = document.createElement("p");

      empty.textContent =
        "No saved results were found for this assessment.";

      section.appendChild(empty);

    } else {

      section.appendChild(
        createResultsTable(results)
      );

    }

    portalView.appendChild(section);

    /* Back button */

    const actions = document.createElement("div");

    actions.style.cssText =
      "margin-top:20px;text-align:center;";

    const backButton = document.createElement("button");

    backButton.type = "button";
    backButton.className = "secondary";
    backButton.textContent = "Back to Login";

    backButton.addEventListener("click", () => {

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

    actions.appendChild(backButton);
    portalView.appendChild(actions);

  }

  /* =========================================================
     CHECK REQUIRED ELEMENTS
  ========================================================= */

  if (!form || !idInput || !passInput || !portalView) {

    console.error(
      "FCA portal: Required HTML elements are missing."
    );

    return;

  }

  try {

    setupAssessmentControls();

  } catch (error) {

    message(error.message);
    console.error(error);

    if (submit) submit.disabled = true;

    return;

  }

  if (!db) {

    message(
      "Database connection is unavailable. " +
      "Check config.js and your internet connection."
    );

    if (submit) submit.disabled = true;

    return;

  }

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

      console.error(
        "FCA results lookup:",
        error
      );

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
     START IN LOGIN VIEW
  ========================================================= */

  sessionStorage.removeItem(SESSION_KEY);

  showPortal(false);

});
