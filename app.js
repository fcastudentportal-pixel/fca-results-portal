"use strict";

document.addEventListener("DOMContentLoaded", () => {
  /* FCA STUDENT RESULTS PORTAL
     Supabase remains the source of truth.
     This file only displays values returned by the official RPC.
     It does not calculate marks, grades, classifications or positions.
  */

  const db = window.fcaSupabase;
  const $ = id => document.getElementById(id);

  const loginView = $("loginView");
  const form = $("studentLoginForm");
  const idInput = $("studentId");
  const passInput = $("studentPassword");
  const submit = form?.querySelector('button[type="submit"]');
  const togglePassword = $("togglePassword");
  const portalView = $("portalView");

  const FIRST_YEAR = 2026;
  const currentYear = Math.max(FIRST_YEAR, new Date().getFullYear());
  const TERMS = ["Term 1", "Term 2", "Term 3"];
  const ASSESSMENT_TYPES = ["End-of-Term", "Mid-Term", "Continuous Assessment"];

  function message(text, type = "error") {
    let box = $("fcaMessage");
    if (!box) {
      box = document.createElement("div");
      box.id = "fcaMessage";
      box.setAttribute("role", "status");
      box.setAttribute("aria-live", "polite");
      (form || loginView || document.body).appendChild(box);
    }
    box.className = type;
    box.textContent = text;
  }

  function clearMessage() {
    $("fcaMessage")?.remove();
  }

  function showPortal(show) {
    loginView?.classList.toggle("hidden", show);
    portalView?.classList.toggle("hidden", !show);
  }

  if (togglePassword && passInput) {
    togglePassword.addEventListener("click", () => {
      const visible = passInput.type === "password";
      passInput.type = visible ? "text" : "password";
      togglePassword.classList.toggle("is-visible", visible);
      togglePassword.setAttribute("aria-label", visible ? "Hide password" : "Show password");
      togglePassword.setAttribute("aria-pressed", String(visible));
    });
  }

  function populateSelect(id, values, defaultValue) {
    const select = $(id);
    if (!select) throw new Error(`The ${id} dropdown is missing from index.html.`);
    const previousValue = select.value;
    select.replaceChildren();
    values.forEach(value => {
      const option = document.createElement("option");
      option.value = String(value);
      option.textContent = String(value);
      select.appendChild(option);
    });
    select.value = values.includes(previousValue) ? previousValue : String(defaultValue);
    select.required = true;
  }

  function setupAssessmentControls() {
    const years = [];
    for (let year = FIRST_YEAR; year <= currentYear; year++) years.push(String(year));
    populateSelect("academicYear", years, String(currentYear));
    populateSelect("assessmentTerm", TERMS, "Term 1");
    populateSelect("assessmentType", ASSESSMENT_TYPES, "End-of-Term");
  }

  function getSelection() {
    const year = Number($("academicYear")?.value);
    const term = $("assessmentTerm")?.value;
    const assessmentType = $("assessmentType")?.value;

    if (!Number.isInteger(year) || year < FIRST_YEAR || year > currentYear) {
      throw new Error("Please select a valid academic year.");
    }
    if (!TERMS.includes(term)) throw new Error("Please select a valid term.");
    if (!ASSESSMENT_TYPES.includes(assessmentType)) throw new Error("Please select a valid assessment.");
    return { year, term, assessmentType };
  }

  function normalisePayload(data) {
    let payload = data;
    if (Array.isArray(payload) && payload.length === 1) payload = payload[0];
    if (typeof payload === "string") {
      try { payload = JSON.parse(payload); }
      catch { throw new Error("The results service returned invalid data."); }
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new Error("No valid results response was received.");
    }
    return payload;
  }

  function getResults(payload) {
    if (Array.isArray(payload.results)) return payload.results;
    if (Array.isArray(payload.student_results)) return payload.student_results;
    if (Array.isArray(payload.data)) return payload.data;
    return [];
  }

  function getStudent(payload) {
    return payload.student || payload.student_data || payload.profile || null;
  }

  function getOverall(payload) {
    return payload.overall || {};
  }

  function getClassPosition(payload) {
    return payload.class_position || {};
  }

  function friendlyError(serverMessage) {
    const text = String(serverMessage || "");
    if (/fee|payment|paid|balance/i.test(text)) {
      return "Your fee payment does not meet the requirements for this assessment. Please contact the school office.";
    }
    if (/release|published|not available/i.test(text)) {
      return "These results have not been released by the school yet.";
    }
    if (/invalid.*password|incorrect.*password|student.*not found/i.test(text)) {
      return "Student ID or Access Password is incorrect.";
    }
    return "Unable to retrieve results. Please try again.";
  }

  async function fetchResults(studentId, password, selection) {
    if (!db || typeof db.rpc !== "function") {
      throw new Error("Database connection is unavailable. Please check config.js and your internet connection.");
    }

    const { data, error } = await db.rpc("fca_student_get_assessment_results", {
      p_student_id: studentId,
      p_access_password: password,
      p_academic_year: selection.year,
      p_term: selection.term,
      p_assessment_type: selection.assessmentType
    });

    if (error) {
      console.error("FCA Supabase RPC error:", error);
      throw new Error(friendlyError(error.message));
    }

    const payload = normalisePayload(data);
    if (payload.success === false || payload.error) {
      throw new Error(friendlyError(payload.message || payload.error));
    }

    const student = getStudent(payload);
    if (!student) throw new Error("The server did not return a verified student profile.");

    return {
      student,
      results: getResults(payload),
      overall: getOverall(payload),
      classPosition: getClassPosition(payload)
    };
  }

  /* Safe text helpers: values from the database are inserted as text, not HTML. */
  function valueOrDash(value) {
    return value === null || value === undefined || value === "" ? "—" : String(value);
  }

  function makeElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = String(text);
    return element;
  }

  function addSummaryCell(grid, label, value) {
    const cell = makeElement("div", "summary-cell");
    cell.append(
      makeElement("span", "summary-label", label),
      makeElement("strong", "summary-value", valueOrDash(value))
    );
    grid.appendChild(cell);
  }

  function getPositionText(positionObject) {
    if (!positionObject || typeof positionObject !== "object") return "—";
    const position = positionObject.position;
    const total = positionObject.total_students;
    if (position === null || position === undefined) return "—";
    return total === null || total === undefined ? String(position) : `${position}/${total}`;
  }

  function getStudentClass(student) {
    return student.class_name || student.class || (student.form_number ? `Form ${student.form_number}` : "—");
  }

  function getStudentId(student) {
    return student.student_id || student.student_number || "—";
  }

  function formatPaperMarks(paperMarks) {
    if (paperMarks === null || paperMarks === undefined || paperMarks === "") return "—";
    if (Array.isArray(paperMarks)) {
      return paperMarks.map(item => {
        if (item && typeof item === "object") {
          const name = item.paper_name || item.paper || item.name || "";
          const mark = item.mark ?? item.marks ?? item.score;
          return [name, mark].filter(v => v !== "" && v !== null && v !== undefined).join(": ");
        }
        return String(item);
      }).join(" | ");
    }
    if (typeof paperMarks === "object") {
      return Object.entries(paperMarks).map(([key, val]) => `${key}: ${val}`).join(" | ");
    }
    return String(paperMarks);
  }

  function createResultsTable(results) {
    const wrap = makeElement("div", "results-table-wrap");
    const table = makeElement("table", "official-results-table");
    const thead = document.createElement("thead");
    const headerRow = document.createElement("tr");
    ["#", "Subject", "Percentage / Mark", "Subject Position", "Grade", "Classification"].forEach(label => {
      headerRow.appendChild(makeElement("th", "", label));
    });
    thead.appendChild(headerRow);

    const tbody = document.createElement("tbody");
    results.forEach((result, index) => {
      const row = document.createElement("tr");
      const percentageOrMark = result.percentage ?? result.mark;
      const position = getPositionText(result.subject_position);
      const grade = result.grade ?? result.saved_grade;
      const classification = result.classification ?? result.grade_classification;

      [
        index + 1,
        result.subject || result.subject_name || "—",
        valueOrDash(percentageOrMark),
        position,
        valueOrDash(grade),
        valueOrDash(classification)
      ].forEach(value => row.appendChild(makeElement("td", "", value)));

      tbody.appendChild(row);
    });

    table.append(thead, tbody);
    wrap.appendChild(table);
    return wrap;
  }

  function createOfficialDocument(data, selection) {
    const { student, results, overall, classPosition } = data;
    const documentCard = makeElement("article", "results-document");
    documentCard.id = "officialResultsDocument";

    const header = makeElement("div", "results-document-header");
    const titleBlock = document.createElement("div");
    titleBlock.append(
      makeElement("p", "document-kicker", "ACADEMIC PERFORMANCE"),
      makeElement("h2", "", "Student Results")
    );

    const logo = document.createElement("img");
    logo.className = "document-logo";
    logo.src = "fca-logo.png";
    logo.alt = "First Class Academy";
    logo.onerror = () => { logo.style.display = "none"; };
    header.append(titleBlock, logo);
    documentCard.appendChild(header);

    const summary = makeElement("div", "student-summary");
    addSummaryCell(summary, "Full Name", student.full_name || student.name || student.student_name || "Student");
    addSummaryCell(summary, "Student ID", getStudentId(student));
    addSummaryCell(summary, "Class", getStudentClass(student));
    addSummaryCell(summary, "Academic Year", selection.year);
    addSummaryCell(summary, "Term", selection.term);
    addSummaryCell(summary, "Assessment", selection.assessmentType);
    addSummaryCell(summary, "Gender", student.gender || "—");
    addSummaryCell(summary, "Subjects Taken", results.length);
    addSummaryCell(summary, "Position in Class", getPositionText(classPosition));
    documentCard.appendChild(summary);

    if (results.length) {
      documentCard.appendChild(createResultsTable(results));
    } else {
      documentCard.appendChild(makeElement("p", "empty-results", "No saved subject results were found for this assessment."));
    }

    const banner = makeElement("div", "overall-banner");
    const statusBlock = document.createElement("div");
    const rawStatus = overall.status || overall.result_status || "Not Available";
    const displayStatus = String(rawStatus).toUpperCase() === "PASS" ? "Passed" :
      String(rawStatus).toUpperCase() === "FAIL" ? "Not Passed" : rawStatus;

    statusBlock.append(
      makeElement("span", "overall-caption", "Overall Result"),
      makeElement("span", "overall-status", displayStatus)
    );

    const aggregate = overall.aggregate ?? overall.aggregate_points ?? overall.points;
    const pointsText = aggregate !== null && aggregate !== undefined && aggregate !== ""
      ? `PASS/RESULT — ${aggregate} POINTS`
      : "OFFICIAL RESULT";
    banner.append(statusBlock, makeElement("strong", "overall-points", pointsText));
    documentCard.appendChild(banner);

    const footer = makeElement("div", "document-footer");
    footer.append(
      makeElement("h3", "", "OFFICIAL STUDENT RESULTS"),
      makeElement("p", "", "This document represents the academic results recorded by First Class Academy for the assessment indicated above."),
      makeElement("p", "document-warning", "Any alteration or unauthorised reproduction of this document is not permitted.")
    );
    documentCard.appendChild(footer);

    return documentCard;
  }

  function downloadPdf() {
    const target = $("officialResultsDocument");
    if (!target) return message("The results document is not ready to download.");

    if (typeof window.html2pdf !== "function") {
      message("PDF service could not load. Please use Print Result and choose Save as PDF.", "error");
      return;
    }

    const studentId = (target.querySelector(".student-summary .summary-cell:nth-child(2) .summary-value")?.textContent || "student")
      .replace(/[^a-z0-9_-]/gi, "-");
    const options = {
      margin: [8, 8, 8, 8],
      filename: `FCA-Results-${studentId}.pdf`,
      image: { type: "jpeg", quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true, backgroundColor: "#ffffff" },
      jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
      pagebreak: { mode: ["css", "legacy"] }
    };

    window.html2pdf().set(options).from(target).save()
      .catch(error => {
        console.error("FCA PDF generation error:", error);
        message("PDF download failed. Please use Print Result and choose Save as PDF.");
      });
  }

  async function sharePdf() {
    const target = $("officialResultsDocument");
    if (!target) return message("The results document is not ready to share.");

    if (typeof window.html2pdf !== "function") {
      message("PDF service could not load. Please use Download Results PDF first.", "error");
      return;
    }

    try {
      const studentId = (target.querySelector(".student-summary .summary-cell:nth-child(2) .summary-value")?.textContent || "student")
        .replace(/[^a-z0-9_-]/gi, "-");
      const blob = await window.html2pdf().set({
        margin: [8, 8, 8, 8],
        image: { type: "jpeg", quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, backgroundColor: "#ffffff" },
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait" }
      }).from(target).outputPdf("blob");

      const file = new File([blob], `FCA-Results-${studentId}.pdf`, { type: "application/pdf" });

      if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
        await navigator.share({ title: "FCA Student Results", text: "Official First Class Academy student results.", files: [file] });
      } else {
        message("File sharing is not supported by this browser. Download the PDF and share it from your device.", "error");
      }
    } catch (error) {
      if (error?.name !== "AbortError") {
        console.error("FCA share error:", error);
        message("Unable to share the PDF. Please download it and share it from your device.");
      }
    }
  }

  function displayResults(data, selection) {
    if (!portalView) throw new Error("The results display area is missing.");
    portalView.replaceChildren();

    const documentCard = createOfficialDocument(data, selection);
    portalView.appendChild(documentCard);

    const actions = makeElement("div", "results-actions");
    const downloadButton = makeElement("button", "primary", "Download Results PDF");
    downloadButton.type = "button";
    downloadButton.addEventListener("click", downloadPdf);

    const printButton = makeElement("button", "secondary", "Print Result");
    printButton.type = "button";
    printButton.addEventListener("click", () => window.print());

    const shareButton = makeElement("button", "secondary", "Share Results PDF");
    shareButton.type = "button";
    shareButton.addEventListener("click", sharePdf);

    const backButton = makeElement("button", "secondary", "Back to Students");
    backButton.type = "button";
    backButton.addEventListener("click", () => {
      portalView.replaceChildren();
      idInput.value = "";
      passInput.value = "";
      clearMessage();
      showPortal(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    actions.append(downloadButton, printButton, shareButton, backButton);
    portalView.appendChild(actions);
  }

  if (!form || !idInput || !passInput || !portalView) {
    console.error("FCA portal: Required HTML elements are missing.");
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
    message("Database connection is unavailable. Check config.js and your internet connection.");
    if (submit) submit.disabled = true;
    return;
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    clearMessage();

    const studentId = idInput.value.trim();
    const password = passInput.value;
    if (!studentId || !password) {
      message("Enter your Student ID and Access Password.");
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
      const data = await fetchResults(studentId, password, selection);
      displayResults(data, selection);
      passInput.value = "";
      showPortal(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      console.error("FCA results lookup:", error);
      showPortal(false);
      message(error?.message || "Unable to load results. Please try again.");
    } finally {
      if (submit) {
        submit.disabled = false;
        submit.textContent = oldText;
      }
    }
  });

  showPortal(false);
});
