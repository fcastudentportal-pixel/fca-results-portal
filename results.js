
"use strict";

/* =========================================================
   FIRST CLASS ACADEMY — RESULTS MANAGEMENT
   CLASS → STUDENTS → ENTER RESULTS → OVERALL RESULTS

   One general results release control.
   Assessment selectors remain independent.
========================================================= */

const SUBJECTS_FALLBACK = [
  "Agriculture", "Bible Knowledge", "Biology", "Chemistry",
  "Chichewa", "English", "Geography", "History", "Life Skills",
  "Mathematics", "Physics", "Social Studies"
];

const DEFAULT_PAPER_STRUCTURES = {
  English: {
    junior: [{name:"Paper I",max:50},{name:"Paper II",max:50}],
    senior: [{name:"Paper I",max:70},{name:"Paper II",max:60},{name:"Paper III",max:70}]
  },
  Chichewa: {
    junior: [{name:"Paper I",max:50},{name:"Paper II",max:50}],
    senior: [{name:"Paper I",max:70},{name:"Paper II",max:60},{name:"Paper III",max:70}]
  },
  Mathematics: {
    junior: [{name:"Paper I",max:100}],
    senior: [{name:"Paper I",max:100},{name:"Paper II",max:100}]
  },
  Geography: {
    junior: [{name:"Paper I",max:100}],
    senior: [{name:"Paper I",max:100},{name:"Paper II",max:100}]
  },
  Biology: {
    junior: [{name:"Paper I",max:100}],
    senior: [{name:"Paper I",max:100},{name:"Paper II",max:40}]
  },
  Agriculture: {
    junior: [{name:"Paper I",max:100}],
    senior: [{name:"Paper I",max:100},{name:"Paper II",max:40}]
  },
  Chemistry: {
    junior: [{name:"Paper I",max:100}],
    senior: [{name:"Paper I",max:100},{name:"Paper II",max:40}]
  },
  Physics: {
    junior: [{name:"Paper I",max:100}],
    senior: [{name:"Paper I",max:100},{name:"Paper II",max:40}]
  },
  History: {
    junior: [{name:"Paper I",max:100}],
    senior: [{name:"Paper I",max:50},{name:"Paper II",max:120}]
  },
  "Bible Knowledge": {
    junior: [{name:"Paper I",max:100}],
    senior: [{name:"Paper I",max:50},{name:"Paper II",max:120}]
  },
  "Social Studies": {
    junior: [{name:"Paper I",max:100}],
    senior: [{name:"Paper I",max:50},{name:"Paper II",max:100}]
  },
  "Life Skills": {
    junior: [{name:"Paper I",max:100}],
    senior: [{name:"Paper I",max:50},{name:"Paper II",max:100}]
  }
};

/* =========================================================
   GLOBAL VARIABLES
========================================================= */

let db = null;

let allClasses = [];
let allStudents = [];
let allSubjects = [];
let allSubjectPapers = [];
let allResults = [];

let selectedClass = null;
let selectedStudent = null;
let currentStudentResults = [];

let selectedAcademicYear = new Date().getFullYear();
let selectedTerm = "Term 1";
let selectedAssessmentType = "End-of-Term";

let resultsAreReleased = false;
let releaseRequestInProgress = false;
let releaseStatusAvailable = false;

let globalMessageTimer = null;

const dom = {};

const ASSESSMENT_TYPES = [
  "Continuous Assessment",
  "Mid-Term",
  "End-of-Term"
];

const TERMS = ["Term 1", "Term 2", "Term 3"];

document.addEventListener("DOMContentLoaded", init);

/* =========================================================
   INITIALIZATION
========================================================= */

async function init() {
  cacheDom();

  db = window.fcaSupabase;

  if (!db) {
    showGlobalMessage(
      "FCA Supabase client was not found. Check config.js.",
      "error"
    );
    return;
  }

  attachEvents();
  createAssessmentControls();

  try {
    await loadInitialData();
    await loadReleaseStatus();
  } catch (error) {
    console.error("FCA Results initialization error:", error);
    showGlobalMessage(getErrorMessage(error), "error");
  }
}

function cacheDom() {
  [
    "classesView", "studentsView", "entryView", "overallView",
    "classesGrid", "studentsGrid", "selectedClassTitle",
    "selectedClassDescription", "entryStudentAvatar",
    "entryStudentName", "entryStudentId", "entryStudentClass",
    "entryStudentGender", "entryStudentSubtitle",
    "gradingInformation", "resultsEntryBody",
    "resultsEntrySection", "addResultsBtn", "subjectCount",
    "studentName", "studentId", "studentClass", "studentGender",
    "studentSubjectCount", "studentPosition", "overallResultsBody",
    "overallResult", "overallResultDetails", "saveResultsBtn",
    "saveMessage", "globalMessage",
    "resultsReleasePanel", "releaseStatusText",
    "releaseStatusBadge", "releaseResultsBtn", "releaseMessage"
  ].forEach(id => {
    dom[id] = document.getElementById(id);
  });
}

/* =========================================================
   EVENTS
========================================================= */

function attachEvents() {
  document.getElementById("backToClassesBtn")
    ?.addEventListener("click", showClasses);

  document.getElementById("backToStudentsBtn")
    ?.addEventListener("click", showStudents);

  document.getElementById("backToEntryBtn")
    ?.addEventListener("click", showEntry);

  document.getElementById("backToStudentsFromOverallBtn")
    ?.addEventListener("click", showStudents);

  document.getElementById("overallBackBtn")
    ?.addEventListener("click", showStudents);

  document.getElementById("viewOverallFromEntryBtn")
    ?.addEventListener("click", async () => {
      const saved = await saveResults(false);

      if (saved) {
        await loadStudentResults();
        showOverall();
      }
    });

  dom.addResultsBtn?.addEventListener("click", showResultsEntry);

  dom.saveResultsBtn?.addEventListener("click", () => {
    saveResults(true);
  });

  document.getElementById("downloadPdfBtn")
    ?.addEventListener("click", downloadResult);
  document.getElementById("printResultBtn")
  ?.addEventListener("click", printResult);

document.getElementById("emailSummaryBtn")
  ?.addEventListener("click", emailResultSummary);

  dom.releaseResultsBtn?.addEventListener(
    "click",
    toggleResultsRelease
  );
}

function hideResultsEntry() {
  dom.resultsEntrySection?.classList.add("hidden");

  if (dom.addResultsBtn) {
    dom.addResultsBtn.classList.remove("hidden");
    dom.addResultsBtn.textContent = "Add Results";
  }
}

function showResultsEntry() {
  dom.resultsEntrySection?.classList.remove("hidden");
  dom.addResultsBtn?.classList.add("hidden");
}

/* =========================================================
   GENERAL RESULTS RELEASE
========================================================= */

async function callReleaseFunction(releaseValue) {
  const { data, error } = await db.rpc(
    "fca_admin_set_results_release",
    { p_release: releaseValue }
  );

  if (error) throw error;

  const status = Array.isArray(data) ? data[0] : data;

  if (!status || typeof status.is_released !== "boolean") {
    throw new Error("Supabase returned an invalid release status.");
  }

  return status.is_released;
}

async function loadReleaseStatus() {
  if (!db) return false;

  if (dom.releaseResultsBtn) {
    dom.releaseResultsBtn.disabled = true;
    dom.releaseResultsBtn.textContent = "Checking Status...";
  }

  if (dom.releaseStatusText) {
    dom.releaseStatusText.textContent =
      "Checking the current results release status...";
  }

  try {
    resultsAreReleased = await callReleaseFunction(null);
    releaseStatusAvailable = true;
    renderReleaseStatus();
    return true;
  } catch (error) {
    console.error("Could not load release status:", error);

    releaseStatusAvailable = false;

    setReleaseUnavailable(
      "Could not verify release status. " + getErrorMessage(error)
    );

    return false;
  }
}

function renderReleaseStatus() {
  if (dom.releaseStatusText) {
    dom.releaseStatusText.textContent = resultsAreReleased
      ? "Results are released. Students can view results through the student portal."
      : "Results are not released. Students must wait until the administrator publishes them.";
  }

  if (dom.releaseStatusBadge) {
    dom.releaseStatusBadge.textContent = resultsAreReleased
      ? "Released"
      : "Not Released";

    dom.releaseStatusBadge.className =
      "release-status-badge " +
      (resultsAreReleased ? "released" : "unreleased");
  }

  if (dom.releaseResultsBtn) {
    dom.releaseResultsBtn.disabled =
      !releaseStatusAvailable || releaseRequestInProgress;

    if (releaseRequestInProgress) {
      dom.releaseResultsBtn.textContent = "Updating...";
    } else {
      dom.releaseResultsBtn.textContent = resultsAreReleased
        ? "Withdraw Results"
        : "Release Results";
    }
  }
}

function setReleaseUnavailable(message) {
  releaseStatusAvailable = false;

  if (dom.releaseStatusText) {
    dom.releaseStatusText.textContent =
      message || "Release status is currently unavailable.";
  }

  if (dom.releaseStatusBadge) {
    dom.releaseStatusBadge.textContent = "Status Unavailable";
    dom.releaseStatusBadge.className =
      "release-status-badge unreleased";
  }

  if (dom.releaseResultsBtn) {
    dom.releaseResultsBtn.disabled = true;
    dom.releaseResultsBtn.textContent = "Status Unavailable";
  }
}

function showReleaseMessage(message, type) {
  if (!dom.releaseMessage) {
    showGlobalMessage(message, type);
    return;
  }

  dom.releaseMessage.textContent = message;
  dom.releaseMessage.className = "save-message " + type;
  dom.releaseMessage.classList.remove("hidden");
}

async function toggleResultsRelease() {
  if (
    !db ||
    releaseRequestInProgress ||
    !releaseStatusAvailable
  ) {
    return;
  }

  const desiredStatus = !resultsAreReleased;

  const message = desiredStatus
    ? "Are you sure you want to release the results?"
    : "Are you sure you want to withdraw the released results?";

  if (!window.confirm(message)) return;

  releaseRequestInProgress = true;
  renderReleaseStatus();

  try {
    resultsAreReleased = await callReleaseFunction(desiredStatus);
    releaseStatusAvailable = true;

    renderReleaseStatus();

    showReleaseMessage(
      resultsAreReleased
        ? "Results have been released successfully."
        : "Results have been withdrawn successfully.",
      "success"
    );
  } catch (error) {
    console.error("Could not update results release:", error);

    showReleaseMessage(
      "Could not update results release. " + getErrorMessage(error),
      "error"
    );

    releaseStatusAvailable = false;
    await loadReleaseStatus();
  } finally {
    releaseRequestInProgress = false;
    renderReleaseStatus();
  }
}

/* =========================================================
   LOAD DATA
========================================================= */

async function loadInitialData() {
  // Load independent tables together to reduce waiting time.
  await Promise.all([
    loadClasses(),
    loadStudents(),
    loadSubjects(),
    loadSubjectPapers(),
    loadResults()
  ]);

  renderClasses();
}
async function loadSubjectPapers() {
  const { data, error } = await db
    .from("subject_papers")
    .select("*")
    .order("paper_number", { ascending: true });

  if (error) throw error;

  allSubjectPapers = data || [];
}

async function loadClasses() {
  const { data, error } = await db
    .from("classes")
    .select("*")
    .order("form_number", {
      ascending: true,
      nullsFirst: false
    });

  if (error) throw error;
  allClasses = data || [];
}

async function loadStudents() {
  const { data, error } = await db
    .from("students")
    .select("*");

  if (error) throw error;
  allStudents = data || [];
}

async function loadSubjects() {
  let result = await db
    .from("subjects")
    .select("*")
    .order("subject_name", { ascending: true });

  if (result.error) {
    result = await db.from("subjects").select("*");
  }

  if (result.error) {
    console.warn("Subjects could not be loaded:", result.error);
    allSubjects = [];
    return;
  }

  allSubjects = (result.data || []).sort((a, b) =>
    getSubjectName(a).localeCompare(getSubjectName(b))
  );
}

async function loadResults() {
  const { data, error } = await db
    .from("results")
    .select("*");

  if (error) throw error;

  allResults = data || [];
}

/* =========================================================
   ASSESSMENT SELECTORS
   No separate assessment release button or panel.
========================================================= */

function createAssessmentControls() {
  const mainView = document.getElementById("classesView");

  if (!mainView || document.getElementById("fcaAssessmentControls")) {
    return;
  }

  const toolbar = document.createElement("section");
  toolbar.id = "fcaAssessmentControls";
  toolbar.className = "fca-assessment-controls";

  toolbar.innerHTML = `
    <h3>Assessment Settings</h3>

    <div class="fca-assessment-fields">
      <label>
        Academic Year
        <input
          type="number"
          id="fcaAcademicYear"
          min="2000"
          max="2200"
          value="${selectedAcademicYear}"
        >
      </label>

      <label>
        Term
        <select id="fcaTerm">
          ${TERMS.map(term => `
            <option value="${escapeAttribute(term)}"
              ${term === selectedTerm ? "selected" : ""}>
              ${escapeHtml(term)}
            </option>
          `).join("")}
        </select>
      </label>

      <label>
        Assessment
        <select id="fcaAssessmentType">
          ${ASSESSMENT_TYPES.map(type => `
            <option value="${escapeAttribute(type)}"
              ${type === selectedAssessmentType ? "selected" : ""}>
              ${escapeHtml(type)}
            </option>
          `).join("")}
        </select>
      </label>
    </div>

    <p id="fcaAssessmentNotice" role="status"></p>
  `;

  mainView.prepend(toolbar);

  document.getElementById("fcaAcademicYear")
    .addEventListener("change", async event => {
      const value = Number(event.target.value);

      if (!Number.isInteger(value) || value < 2000 || value > 2200) {
        showGlobalMessage("Enter a valid academic year.", "error");
        event.target.value = selectedAcademicYear;
        return;
      }

      selectedAcademicYear = value;
      await refreshSelectedAssessment();
    });

  document.getElementById("fcaTerm")
    .addEventListener("change", async event => {
      selectedTerm = event.target.value;
      await refreshSelectedAssessment();
    });

  document.getElementById("fcaAssessmentType")
    .addEventListener("change", async event => {
      selectedAssessmentType = event.target.value;
      await refreshSelectedAssessment();
    });

  const style = document.createElement("style");

  style.textContent = `
    .fca-assessment-controls {
      margin: 0 0 24px;
      padding: 18px;
      border: 1px solid #e4d8da;
      border-radius: 12px;
      background: #fff;
    }

    .fca-assessment-fields {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
      margin: 14px 0;
    }

    .fca-assessment-fields label {
      display: flex;
      flex-direction: column;
      gap: 7px;
      font-weight: 600;
    }

    .fca-assessment-fields input,
    .fca-assessment-fields select {
      width: 100%;
      min-width: 0;
      padding: 10px;
      border: 1px solid #d7c9cc;
      border-radius: 7px;
      background: white;
    }

    #fcaAssessmentNotice {
      margin: 10px 0 0;
      color: #3e0714;
    }

    @media (max-width: 650px) {
      .fca-assessment-fields {
        grid-template-columns: 1fr;
      }
    }
  `;

  document.head.appendChild(style);

  updateAssessmentNotice();
}

function updateAssessmentNotice() {
  const notice = document.getElementById("fcaAssessmentNotice");

  if (notice) {
    notice.textContent =
      "Selected assessment: " +
      selectedAssessmentType + ", " +
      selectedTerm + ", " +
      selectedAcademicYear;
  }
}

async function refreshSelectedAssessment() {
  updateAssessmentNotice();

  currentStudentResults = [];

  if (selectedStudent) {
    try {
      await loadStudentResults();
      renderResultEntry();
    } catch (error) {
      console.error("Assessment results refresh error:", error);
      showGlobalMessage(getErrorMessage(error), "error");
    }
  }
}

/* =========================================================
   RENDER CLASSES
========================================================= */

function renderClasses() {
  if (!dom.classesGrid) return;

  dom.classesGrid.innerHTML = "";

  if (!allClasses.length) {
    dom.classesGrid.innerHTML = `
      <div class="empty-state">
        <h3>No Classes Found</h3>
        <p>Create classes from the FCA Classes page before entering results.</p>
      </div>
    `;
    return;
  }

  allClasses.forEach(classItem => {
    const students = getStudentsForClass(classItem);
    const card = document.createElement("article");

    card.className = "class-result-card";

    card.innerHTML = `
      <div class="class-card-top">
        <div class="class-icon">${escapeHtml(getClassInitial(classItem))}</div>
        <div class="class-form">${escapeHtml(getClassFormLabel(classItem))}</div>
      </div>

      <h3>${escapeHtml(getClassName(classItem))}</h3>

      <div class="class-code">${escapeHtml(getClassCode(classItem))}</div>

      <div class="class-card-bottom">
        <span class="student-count">
          ${students.length}
          ${students.length === 1 ? "Student" : "Students"}
        </span>
        <span class="open-class">View Students →</span>
      </div>
    `;

    card.addEventListener("click", () => openClass(classItem));
    dom.classesGrid.appendChild(card);
  });
}

function openClass(classItem) {
  selectedClass = classItem;

  if (dom.selectedClassTitle) {
    dom.selectedClassTitle.textContent = getClassName(classItem);
  }

  if (dom.selectedClassDescription) {
    dom.selectedClassDescription.textContent =
      "Students in " + getClassName(classItem);
  }

  renderStudents();
  showView("students");
}

/* =========================================================
   RENDER STUDENTS
========================================================= */

function renderStudents() {
  if (!dom.studentsGrid) return;

  dom.studentsGrid.innerHTML = "";

  if (!selectedClass) return;

  const students = getStudentsForClass(selectedClass).slice().sort((a, b) =>
  getStudentName(a).localeCompare(
    getStudentName(b),
    undefined,
    { sensitivity: "base" }
  )
);

  if (!students.length) {
    dom.studentsGrid.innerHTML = `
      <div class="empty-state">
        <h3>No Students Found</h3>
        <p>There are currently no students registered in
          ${escapeHtml(getClassName(selectedClass))}.
        </p>
      </div>
    `;
    return;
  }

  students.forEach(student => {
    const card = document.createElement("article");
    card.className = "student-result-card";

    card.innerHTML = `
      <div class="student-card-main">
        <div class="student-avatar">
          ${escapeHtml(getInitials(getStudentName(student)))}
        </div>

        <div>
          <h3>${escapeHtml(getStudentName(student))}</h3>
          <div class="student-id">${escapeHtml(getStudentId(student))}</div>
        </div>
      </div>

      <div class="student-card-details">
        <span class="student-chip">
          Gender: ${escapeHtml(getStudentGender(student))}
        </span>
        <span class="student-chip">
          Class: ${escapeHtml(getClassName(selectedClass))}
        </span>
      </div>

      <div class="student-card-actions">
        <button type="button" class="primary-button enter-results-btn">
          Enter Results
        </button>

        <button type="button" class="secondary-button overall-results-btn">
          Overall Results
        </button>
      </div>
    `;

    card.querySelector(".enter-results-btn")
      .addEventListener("click", event => {
        event.stopPropagation();
        openStudentEntry(student);
      });

    card.querySelector(".overall-results-btn")
      .addEventListener("click", event => {
        event.stopPropagation();
        openStudentOverall(student);
      });

    dom.studentsGrid.appendChild(card);
  });
}

/* =========================================================
   STUDENT ENTRY
========================================================= */

async function openStudentEntry(student) {
  selectedStudent = student;

  showResultsEntry();
  renderEntryStudentInformation();

  if (dom.resultsEntryBody) {
    dom.resultsEntryBody.innerHTML = `
      <tr>
        <td colspan="7">
          <div class="table-loading">Loading subjects...</div>
        </td>
      </tr>
    `;
  }

  showView("entry");

  try {
    await loadStudentResults();
    renderResultEntry();
  } catch (error) {
    console.error(error);

    if (dom.resultsEntryBody) {
      dom.resultsEntryBody.innerHTML = `
        <tr>
          <td colspan="7">
            <div class="table-loading">Could not load student results.</div>
          </td>
        </tr>
      `;
    }

    showGlobalMessage(getErrorMessage(error), "error");
  }
}

function renderEntryStudentInformation() {
  if (!selectedStudent) return;

  const name = getStudentName(selectedStudent);
  const form = getEffectiveFormNumber(selectedStudent);

  if (dom.entryStudentName) dom.entryStudentName.textContent = name;
  if (dom.entryStudentId) dom.entryStudentId.textContent = getStudentId(selectedStudent);
  if (dom.entryStudentGender) dom.entryStudentGender.textContent = getStudentGender(selectedStudent);
  if (dom.entryStudentClass) dom.entryStudentClass.textContent = getClassName(selectedClass);

  if (dom.entryStudentSubtitle) {
    dom.entryStudentSubtitle.textContent =
      "Enter academic results for " + name;
  }

  if (dom.entryStudentAvatar) {
    dom.entryStudentAvatar.textContent = getInitials(name);
  }

  if (dom.gradingInformation) {
    dom.gradingInformation.textContent = form >= 3
      ? "Senior grading: Grade 1 (90–100), Grade 2 (85–89), Grade 3 (75–84), Grade 4 (65–74), Grade 5 (55–64), Grade 6 (50–54), Grade 7 (40–49), Grade 8 (35–39), Grade 9 (0–34). English must be passed. At least six subjects must be passed."
      : "Junior grading: A (85–100), B (70–84), C (55–69), D (40–54), F (0–39). Overall pass requires at least six passed subjects and English must be passed.";
  }
}

async function loadStudentResults() {
  if (!selectedStudent) return;

  const studentId = getDatabaseId(selectedStudent);

  const { data, error } = await db
    .from("results")
    .select("*")
    .eq("student_id", studentId)
    .eq("academic_year", selectedAcademicYear)
    .eq("term", selectedTerm)
    .eq("assessment_type", selectedAssessmentType);

  if (error) {
    console.error("Could not load selected assessment results:", error);
    throw error;
  }

  currentStudentResults = data || [];

  // Replace only this student's selected assessment in the local cache.
  allResults = allResults.filter(result =>
    !(
      String(result.student_id) === String(studentId) &&
      Number(result.academic_year) === Number(selectedAcademicYear) &&
      result.term === selectedTerm &&
      result.assessment_type === selectedAssessmentType
    )
  ).concat(currentStudentResults);
}

/* =========================================================
   RENDER RESULT ENTRY
========================================================= */

function renderResultEntry() {
  const subjects = getSubjectsForStudent(selectedStudent);

  if (dom.subjectCount) {
    dom.subjectCount.textContent = subjects.length;
  }

  if (!dom.resultsEntryBody) return;

  dom.resultsEntryBody.innerHTML = "";

  if (!subjects.length) {
    dom.resultsEntryBody.innerHTML = `
      <tr>
        <td colspan="7">
          <div class="table-loading">
            No subjects have been assigned to this student.
          </div>
        </td>
      </tr>
    `;
    return;
  }

  subjects.forEach((subject, index) => {
    const subjectId = getDatabaseId(subject);

    const existing = currentStudentResults.find(result =>
      String(result.subject_id) === String(subjectId)
    );

    const papers = getPaperStructure(subject, selectedStudent);
    const paperValues = getExistingPaperValues(existing, papers);
    const calculation = calculateSubjectPercentage(papers, paperValues);
    const grading = getSubjectGrading(
      calculation.percentage,
      selectedStudent
    );

    const row = document.createElement("tr");
    row.dataset.subjectId = subjectId;

    row.innerHTML = `
      <td>${index + 1}</td>

      <td class="subject-name">
        ${escapeHtml(getSubjectName(subject))}
      </td>

      <td>
        <div class="paper-list">
          ${papers.map((paper, paperIndex) => `
            <div class="paper-row">
              <span class="paper-label">${escapeHtml(paper.name)}</span>
              <span class="paper-max">/ ${paper.max}</span>

              <input
                type="number"
                class="paper-mark-input"
                data-paper-index="${paperIndex}"
                min="0"
                max="${paper.max}"
                step="1"
                value="${escapeAttribute(paperValues[paperIndex] ?? "")}"
                placeholder="0"
                aria-label="${escapeAttribute(paper.name + " mark")}"
              >
            </div>
          `).join("")}

          <div class="paper-total">
            Total:
            <span class="paper-obtained">${calculation.obtained}</span> /
            <span class="paper-maximum">${calculation.maximum}</span>
          </div>
        </div>
      </td>

      <td class="percentage-cell">
        <div class="percentage-value">
          ${calculation.percentage === null ? "—" : calculation.percentage + "%"}
        </div>
        <div class="percentage-detail">
          ${calculation.percentage === null
            ? "No complete marks"
            : calculation.obtained + " / " + calculation.maximum}
        </div>
      </td>

      <td>
        <div class="grade-value">
          ${grading ? escapeHtml(String(grading.grade)) : "—"}
        </div>
      </td>

      <td>
        <div class="classification-value">
          ${grading ? escapeHtml(grading.remark) : "—"}
        </div>
      </td>

      <td>
        <span class="result-status ${
          !grading ? "status-empty" :
          grading.passed ? "status-pass" : "status-fail"
        }">
          ${!grading ? "—" : grading.passed ? "Pass" : "Fail"}
        </span>
      </td>
    `;

    const inputs = Array.from(
      row.querySelectorAll(".paper-mark-input")
    );

    const elements = {
      percentage: row.querySelector(".percentage-value"),
      detail: row.querySelector(".percentage-detail"),
      obtained: row.querySelector(".paper-obtained"),
      maximum: row.querySelector(".paper-maximum"),
      grade: row.querySelector(".grade-value"),
      classification: row.querySelector(".classification-value"),
      status: row.querySelector(".result-status")
    };

    inputs.forEach(input => {
      input.addEventListener("input", () => {
        updateSubjectRow(row, papers, inputs, elements);
      });
    });

    dom.resultsEntryBody.appendChild(row);
  });
}

function updateSubjectRow(row, papers, inputs, elements) {
  let invalid = false;

  const values = inputs.map((input, index) => {
    const raw = input.value.trim();

    if (raw === "") {
      input.classList.remove("invalid");
      return null;
    }

    const value = Number(raw);

    if (
      !Number.isFinite(value) ||
      value < 0 ||
      value > papers[index].max
    ) {
      input.classList.add("invalid");
      invalid = true;
      return null;
    }

    input.classList.remove("invalid");
    return value;
  });

  if (invalid) {
    elements.percentage.textContent = "Invalid";
    elements.detail.textContent = "Check paper marks";
    elements.obtained.textContent = "—";
    elements.maximum.textContent = "—";
    elements.grade.textContent = "—";
    elements.classification.textContent = "Invalid";
    elements.status.textContent = "Invalid";
    elements.status.className = "result-status status-invalid";
    return;
  }

  const calculation = calculateSubjectPercentage(papers, values);

  elements.obtained.textContent = calculation.obtained;
  elements.maximum.textContent = calculation.maximum;

  if (calculation.percentage === null) {
    elements.percentage.textContent = "—";
    elements.detail.textContent = "Complete all papers";
    elements.grade.textContent = "—";
    elements.classification.textContent = "—";
    elements.status.textContent = "—";
    elements.status.className = "result-status status-empty";
    return;
  }

  elements.percentage.textContent = calculation.percentage + "%";
  elements.detail.textContent =
    calculation.obtained + " / " + calculation.maximum;

  const grading = getSubjectGrading(
    calculation.percentage,
    selectedStudent
  );

  elements.grade.textContent = grading ? grading.grade : "—";
  elements.classification.textContent = grading ? grading.remark : "—";
  elements.status.textContent = grading
    ? (grading.passed ? "Pass" : "Fail")
    : "—";

  elements.status.className = "result-status " +
    (grading
      ? (grading.passed ? "status-pass" : "status-fail")
      : "status-empty");
}

/* =========================================================
   SUBJECT PERCENTAGE AND GRADING
========================================================= */

function calculateSubjectPercentage(papers, values) {
  const maximum = papers.reduce(
    (sum, paper) => sum + Number(paper.max),
    0
  );

  const entered = values.filter(value =>
    value !== null &&
    value !== undefined &&
    value !== "" &&
    Number.isFinite(Number(value))
  );

  const obtained = entered.reduce(
    (sum, value) => sum + Number(value),
    0
  );

  if (!entered.length || entered.length !== papers.length) {
    return { obtained, maximum, percentage: null };
  }

  return {
    obtained,
    maximum,
    percentage: maximum > 0
      ? Math.round(obtained / maximum * 100)
      : 0
  };
}

function getSeniorGrade(percentage) {
  const value = Number(percentage);

  if (value >= 90) return {grade:1,remark:"Pass with Distinction (Outstanding)",passed:true};
  if (value >= 85) return {grade:2,remark:"Pass with Distinction (Excellent)",passed:true};
  if (value >= 75) return {grade:3,remark:"Pass with Credit (Good)",passed:true};
  if (value >= 65) return {grade:4,remark:"Pass with Credit (Competent)",passed:true};
  if (value >= 55) return {grade:5,remark:"Pass with Credit (Satisfactory)",passed:true};
  if (value >= 50) return {grade:6,remark:"Pass with Credit (Minimum Credit)",passed:true};
  if (value >= 40) return {grade:7,remark:"Ordinary Pass",passed:true};
  if (value >= 35) return {grade:8,remark:"Ordinary Pass",passed:true};

  return {grade:9,remark:"Fail",passed:false};
}

function getJuniorGrade(percentage) {
  const value = Number(percentage);

  if (value >= 85) return {grade:"A",remark:"Excellent / Distinction",passed:true};
  if (value >= 70) return {grade:"B",remark:"Very Good",passed:true};
  if (value >= 55) return {grade:"C",remark:"Good",passed:true};
  if (value >= 40) return {grade:"D",remark:"Average / Pass",passed:true};

  return {grade:"F",remark:"Fail",passed:false};
}

function getSubjectGrading(percentage, student) {
  if (percentage === null || percentage === undefined) return null;

  return getEffectiveFormNumber(student) >= 3
    ? getSeniorGrade(percentage)
    : getJuniorGrade(percentage);
}




function getPaperStructure(subject, student) {
  if (!subject || !student) return [];

  const subjectId = getDatabaseId(subject);

  const normalize = value =>
    String(value || "").trim().toLowerCase();

  // Get configurations belonging to this exact subject.
  // Form number is already determined by the subject record.
  const subjectConfigurations = allSubjectPapers.filter(paper =>
    String(paper.subject_id) === String(subjectId)
  );

  // Get only papers for the selected assessment.
  const configuredPapers = subjectConfigurations
    .filter(paper =>
      normalize(paper.assessment_type) ===
      normalize(selectedAssessmentType)
    )
    .sort((a, b) =>
      Number(a.paper_number || 0) -
      Number(b.paper_number || 0)
    )
    .map(paper => ({
      name: paper.paper_name || "Paper I",
      max: Number(paper.max_marks)
    }));

  if (configuredPapers.length > 0) {
    return configuredPapers;
  }

  // Never use another assessment's paper configuration.
  if (subjectConfigurations.length > 0) {
    console.warn(
      "No paper configuration found:",
      getSubjectName(subject),
      selectedAssessmentType
    );

    return [];
  }

  // Legacy fallback for subjects without saved configurations.
  const stored = extractStoredPapers(subject);

  if (stored.length > 0) return stored;

  const structure = DEFAULT_PAPER_STRUCTURES[getSubjectName(subject)];

  if (!structure) {
    return [{ name: "Paper I", max: 100 }];
  }

  return getEffectiveFormNumber(student) >= 3
    ? structure.senior
    : structure.junior;
}




function extractStoredPapers(subject) {
  if (!subject) return [];

  const fields = [
    "papers", "paper_structure", "paper_marks",
    "mark_structure", "paper_config", "assessment_structure"
  ];

  for (const field of fields) {
    let value = subject[field];

    if (value === null || value === undefined) continue;

    if (typeof value === "string") {
      try {
        value = JSON.parse(value);
      } catch {
        continue;
      }
    }

    if (!Array.isArray(value)) continue;

    const normalized = value.map((item, index) => {
      if (typeof item === "number") {
        return {
          name: "Paper " + romanNumber(index + 1),
          max: item
        };
      }

      if (item && typeof item === "object") {
        const max = Number(
          item.max_marks ??
          item.maximum_marks ??
          item.max ??
          item.marks ??
          item.total ??
          100
        );

        return {
          name: item.paper_name ||
            item.name ||
            item.paper ||
            ("Paper " + romanNumber(index + 1)),
          max: Number.isFinite(max) ? max : 100
        };
      }

      return null;
    }).filter(Boolean);

    if (normalized.length) return normalized;
  }

  return [];
}

function getExistingPaperValues(result, papers) {
  if (!result) return papers.map(() => "");

  for (const field of [
    "paper_marks", "papers", "marks_by_paper",
    "paper_results", "paper_scores"
  ]) {
    let value = result[field];

    if (value === null || value === undefined) continue;

    if (typeof value === "string") {
      try {
        value = JSON.parse(value);
      } catch {
        continue;
      }
    }

    if (Array.isArray(value)) {
      return papers.map((paper, index) => {
        const item = value[index];

        if (item === null || item === undefined) return "";
        if (typeof item === "number") return item;

        if (typeof item === "object") {
          return item.mark ?? item.value ?? "";
        }

        return "";
      });
    }

    if (value && typeof value === "object") {
      return papers.map((paper, index) => {
        for (const key of [
          paper.name,
          String(index),
          String(index + 1),
          "paper" + (index + 1)
        ]) {
          if (value[key] !== undefined) return value[key];
        }

        return "";
      });
    }
  }

  if (
    result.mark !== null &&
    result.mark !== undefined &&
    papers.length === 1
  ) {
    const mark = Number(result.mark);

    if (Number.isFinite(mark)) return [mark];
  }

  return papers.map(() => "");
}

/* =========================================================
   STUDENT SUBJECT ASSIGNMENTS
========================================================= */

function getSubjectsForStudent(student) {
  if (!student) return [];

  const selectedValues = extractStudentSubjectIds(student);

  if (!selectedValues.length) return [];

  const studentForm = getEffectiveFormNumber(student);

  const assigned = allSubjects.filter(subject => {
    const subjectForm = getSubjectFormNumber(subject);

    if (
      subjectForm !== null &&
      Number(subjectForm) !== studentForm
    ) {
      return false;
    }

    const subjectId = getDatabaseId(subject);
    const subjectName = getSubjectName(subject).trim().toLowerCase();

    return selectedValues.some(value => {
      if (value && typeof value === "object") {
        const valueId = value.id || value.subject_id;
        const valueName =
          value.subject_name || value.name || value.subject;

        if (
          valueId &&
          subjectId &&
          String(valueId) === String(subjectId)
        ) {
          return true;
        }

        return valueName
          ? String(valueName).trim().toLowerCase() === subjectName
          : false;
      }

      if (subjectId && String(value) === String(subjectId)) {
        return true;
      }

      return String(value).trim().toLowerCase() === subjectName;
    });
  });

  const seen = new Set();

  return assigned.filter(subject => {
    const key = getSubjectName(subject).trim().toLowerCase();

    if (seen.has(key)) return false;

    seen.add(key);
    return true;
  }).sort((a, b) =>
    getSubjectName(a).localeCompare(getSubjectName(b))
  );
}

function extractStudentSubjectIds(student) {
  for (const field of [
    "subject_ids", "subjects", "selected_subjects", "subjects_taken"
  ]) {
    let value = student[field];

    if (value === null || value === undefined) continue;

    if (typeof value === "string") {
      try {
        value = JSON.parse(value);
      } catch {
        value = value.split(",")
          .map(item => item.trim())
          .filter(Boolean);
      }
    }

    if (Array.isArray(value)) {
      return value.map(item => {
        if (item && typeof item === "object") {
          return item.id ||
            item.subject_id ||
            item.subject_name ||
            item.name ||
            item.subject;
        }

        return item;
      }).filter(Boolean);
    }
  }

  return [];
}

/* =========================================================
   OVERALL CALCULATIONS
========================================================= */

function isEnglishSubject(subject) {
  return getSubjectName(subject).trim().toLowerCase() === "english";
}

function calculateSeniorOverall(resultRows) {
  const english = resultRows.find(item =>
    isEnglishSubject(item.subject)
  );

  const completedRows = resultRows
    .filter(item => item.calculation.percentage !== null)
    .map(item => ({
      ...item,
      grading: getSeniorGrade(item.calculation.percentage)
    }));

  const passedRows = completedRows.filter(item =>
    item.grading.passed
  );

  const selectedSubjects = [...completedRows]
    .sort((a, b) =>
      Number(a.grading.grade) - Number(b.grading.grade)
    )
    .slice(0, 6);

  const aggregate = selectedSubjects.length === 6
    ? selectedSubjects.reduce(
        (sum, item) => sum + Number(item.grading.grade),
        0
      )
    : null;

  const englishCompleted = Boolean(
    english && english.calculation.percentage !== null
  );

  const englishPassed = englishCompleted
    ? getSeniorGrade(english.calculation.percentage).passed
    : false;

  const passed = englishPassed && passedRows.length >= 6;

  let reason = "Pass requirements met.";

  if (!englishCompleted) {
    reason = english
      ? "English must be completed."
      : "English result is required.";
  } else if (!englishPassed) {
    reason = "English must be passed.";
  } else if (passedRows.length < 6) {
    reason = "At least six subjects must be passed.";
  }

  return {
    type: "senior",
    valid: englishCompleted && completedRows.length >= 6,
    passed,
    reason,
    aggregate,
    selectedSubjects,
    passedCount: passedRows.length,
    englishPassed
  };
}

function calculateJuniorOverall(resultRows) {
  const english = resultRows.find(item =>
    isEnglishSubject(item.subject)
  );

  const gradedRows = resultRows
    .filter(item => item.calculation.percentage !== null)
    .map(item => ({
      ...item,
      grading: getJuniorGrade(item.calculation.percentage)
    }));

  const passedRows = gradedRows.filter(item =>
    item.grading.passed
  );

  const englishGrade =
    english && english.calculation.percentage !== null
      ? getJuniorGrade(english.calculation.percentage)
      : null;

  const englishPassed = Boolean(
    englishGrade && englishGrade.passed
  );

  const valid = passedRows.length >= 6 && englishPassed;

  let reason = "Minimum junior pass requirements met.";

  if (!englishGrade) {
    reason = "English must be completed.";
  } else if (!englishPassed) {
    reason = "English must be passed.";
  } else if (passedRows.length < 6) {
    reason = "At least six subjects must be passed.";
  }

  return {
    valid,
    passed: valid,
    reason,
    passedCount: passedRows.length,
    englishPassed,
    selectedSubjects: passedRows
  };
}

function calculateOverall(resultRows, student) {
  if (getEffectiveFormNumber(student) >= 3) {
    return {
      type: "senior",
      ...calculateSeniorOverall(resultRows)
    };
  }

  return {
    type: "junior",
    ...calculateJuniorOverall(resultRows)
  };
}

function renderOverallSummary(overall) {
  if (!overall) return;

  const isSenior = overall.type === "senior";

  if (!isSenior) {
    if (dom.overallResult) {
      dom.overallResult.textContent =
        overall.valid && overall.passed ? "PASS" : "FAIL";
    }

    if (dom.overallResultDetails) {
      dom.overallResultDetails.textContent = overall.reason || "";
    }

    return;
  }

  const passedCount = Number(overall.passedCount || 0);
  const englishPassed = overall.englishPassed;

  const passed =
    englishPassed === true &&
    passedCount >= 6 &&
    overall.valid === true &&
    overall.passed === true;

  let detailsText = "Passed";

  if (englishPassed !== true) {
    detailsText = "English must be passed.";
  } else if (passedCount < 6) {
    detailsText = "At least six subjects must be passed.";
  }

  if (dom.overallResult) {
    const hasAggregate =
      overall.aggregate !== null &&
      overall.aggregate !== undefined &&
      overall.aggregate !== "";

    dom.overallResult.textContent = hasAggregate
      ? `${passed ? "PASS" : "FAIL"} - ${overall.aggregate} POINTS`
      : passed ? "PASS" : "FAIL";
  }

  if (dom.overallResultDetails) {
    dom.overallResultDetails.textContent = detailsText;
  }
}

/* =========================================================
   RENDER OVERALL RESULTS
========================================================= */

function renderOverallResults() {
  if (!selectedStudent) return;
  ensureOfficialResultElements();

  const subjects = getSubjectsForStudent(selectedStudent);

  const resultRows = subjects.map(subject => {
    const subjectId = getDatabaseId(subject);

    const result = currentStudentResults.find(item =>
      String(item.subject_id) === String(subjectId)
    );

    const papers = getPaperStructure(subject, selectedStudent);
    const values = getExistingPaperValues(result, papers);

    const calculation = calculateSubjectPercentage(papers, values);

    const grading = getSubjectGrading(
      calculation.percentage,
      selectedStudent
    );

    return {
      subject,
      result,
      papers,
      values,
      calculation,
      grading
    };
  });

  if (dom.studentName) {
    dom.studentName.textContent = getStudentName(selectedStudent);
  }

  if (dom.studentId) {
    dom.studentId.textContent = getStudentId(selectedStudent);
  }

  if (dom.studentClass) {
    dom.studentClass.textContent = getClassName(selectedClass);
  }

  if (dom.studentGender) {
    dom.studentGender.textContent = getStudentGender(selectedStudent);
  }

  if (dom.studentSubjectCount) {
    dom.studentSubjectCount.textContent = subjects.length;
  }

  if (!dom.overallResultsBody) return;

  dom.overallResultsBody.innerHTML = "";

  if (!resultRows.length) {
    dom.overallResultsBody.innerHTML = `
      <tr>
        <td colspan="6">
          <div class="table-loading">No subjects found.</div>
        </td>
      </tr>
    `;

    if (dom.overallResult) {
      dom.overallResult.textContent = "NO RESULTS";
    }

    if (dom.overallResultDetails) {
      dom.overallResultDetails.textContent =
        "No subjects are available.";
    }

    if (dom.studentPosition) {
      dom.studentPosition.textContent =
        "—/" + getStudentsForClass(selectedClass).length;
    }

    return;
  }

  resultRows.forEach((item, index) => {
    const row = document.createElement("tr");
    const percentage = item.calculation.percentage;

    const subjectPosition = getSubjectPosition(
      item.subject,
      percentage
    );

    row.innerHTML = `
      <td>${index + 1}</td>

      <td>
        <strong>${escapeHtml(getSubjectName(item.subject))}</strong>
      </td>

      <td class="overall-percentage">
        ${percentage === null ? "—" : percentage + "%"}
      </td>

      <td class="subject-position">
        ${escapeHtml(subjectPosition)}
      </td>

      <td class="overall-grade">
        ${item.grading
          ? escapeHtml(String(item.grading.grade))
          : "—"}
      </td>

      <td class="overall-classification">
        ${item.grading
          ? escapeHtml(item.grading.remark)
          : "Not entered"}
      </td>
    `;

    dom.overallResultsBody.appendChild(row);
  });

  const overall = calculateOverall(resultRows, selectedStudent);

renderOverallSummary(overall);
renderStudentPosition();
ensureOfficialResultElements();
}

/* =========================================================
   SUBJECT POSITION
========================================================= */

function isSelectedAssessment(result) {
  return (
    Number(result.academic_year) === Number(selectedAcademicYear) &&
    result.term === selectedTerm &&
    result.assessment_type === selectedAssessmentType
  );
}

function getSubjectPosition(subject, currentPercentage) {
  if (!selectedClass || !selectedStudent || !subject) {
    return "—";
  }

  const subjectId = getDatabaseId(subject);
  const subjectName = getSubjectName(subject).trim().toLowerCase();

  const eligibleStudents = getStudentsForClass(selectedClass)
    .filter(student => {
      return getSubjectsForStudent(student).some(assigned => {
        const assignedId = getDatabaseId(assigned);

        if (
          subjectId !== null &&
          assignedId !== null
        ) {
          return String(assignedId) === String(subjectId);
        }

        return getSubjectName(assigned).trim().toLowerCase() === subjectName;
      });
    });

  const denominator = eligibleStudents.length;

  if (!denominator) return "—";

  if (
    currentPercentage === null ||
    currentPercentage === undefined ||
    !Number.isFinite(Number(currentPercentage))
  ) {
    return "—/" + denominator;
  }

  const completedResults = [];

  eligibleStudents.forEach(student => {
    const studentId = getDatabaseId(student);

    const savedResult = allResults.find(result =>
      String(result.student_id) === String(studentId) &&
      isSelectedAssessment(result) &&
      (
        String(result.subject_id) === String(subjectId) ||
        (
          result.subject_id === null &&
          String(result.subject || "").trim().toLowerCase() === subjectName
        )
      )
    );

    if (!savedResult) return;

    const papers = getPaperStructure(subject, student);
    const values = getExistingPaperValues(savedResult, papers);

    const calculation = calculateSubjectPercentage(papers, values);

    let percentage = calculation.percentage;

    if (
      percentage === null &&
      savedResult.mark !== null &&
      savedResult.mark !== undefined &&
      savedResult.mark !== ""
    ) {
      const storedMark = Number(savedResult.mark);

      if (
        Number.isFinite(storedMark) &&
        storedMark >= 0 &&
        storedMark <= 100
      ) {
        percentage = Math.round(storedMark);
      }
    }

    if (percentage === null) return;

    completedResults.push({
      studentId: String(studentId),
      percentage: Number(percentage)
    });
  });

  completedResults.sort((a, b) =>
    b.percentage - a.percentage
  );

  const currentId = String(getDatabaseId(selectedStudent));

  const currentRecord = completedResults.find(record =>
    record.studentId === currentId
  );

  const selectedPercentage = Number(currentPercentage);

  const rank = 1 + completedResults.filter(record =>
    record.percentage > selectedPercentage
  ).length;

  if (!currentRecord) return "—/" + denominator;

  return rank + "/" + denominator;
}

/* =========================================================
   CLASS POSITION
========================================================= */

function getRankingGradeValue(grade, formNumber) {
  if (formNumber >= 3) {
    const value = Number(grade);
    return Number.isFinite(value) ? value : 99;
  }

  const order = {A:1,B:2,C:3,D:4,F:5};

  return order[String(grade).toUpperCase()] ?? 99;
}

function compareGradeLists(a, b, formNumber) {
  const length = Math.min(a.length, b.length);

  for (let i = 0; i < length; i++) {
    const difference =
      getRankingGradeValue(a[i], formNumber) -
      getRankingGradeValue(b[i], formNumber);

    if (difference !== 0) return difference;
  }

  return b.length - a.length;
}

function buildStudentRankingRecord(student) {
  const formNumber = getEffectiveFormNumber(student);
  const subjects = getSubjectsForStudent(student);
  const studentId = getDatabaseId(student);

  if (!subjects.length || studentId === null || studentId === undefined) {
    return null;
  }

  const savedResults = allResults.filter(result =>
    String(result.student_id) === String(studentId) &&
    isSelectedAssessment(result)
  );

  const rows = subjects.map(subject => {
    const subjectId = getDatabaseId(subject);

    const saved = savedResults.find(result =>
      String(result.subject_id) === String(subjectId)
    );

    const papers = getPaperStructure(subject, {
      ...student,
      form_number: formNumber
    });

    const values = getExistingPaperValues(saved, papers);

    const calculation = calculateSubjectPercentage(papers, values);

    if (calculation.percentage === null) return null;

    const grading = formNumber >= 3
      ? getSeniorGrade(calculation.percentage)
      : getJuniorGrade(calculation.percentage);

    return {
      subject,
      calculation,
      grading
    };
  }).filter(Boolean);

  if (!rows.length) return null;

  const bestSix = [...rows]
    .filter(row => row.grading.passed)
    .sort((a, b) => {
      if (formNumber >= 3) {
        return Number(a.grading.grade) - Number(b.grading.grade);
      }

      return getRankingGradeValue(a.grading.grade, formNumber) -
        getRankingGradeValue(b.grading.grade, formNumber);
    })
    .slice(0, 6);

  const bestIds = new Set(
    bestSix.map(row => String(getDatabaseId(row.subject)))
  );

  const remainingGrades = rows
    .filter(row =>
      !bestIds.has(String(getDatabaseId(row.subject)))
    )
    .map(row => row.grading.grade)
    .sort((a, b) => {
      if (formNumber >= 3) return Number(a) - Number(b);

      return getRankingGradeValue(a, formNumber) -
        getRankingGradeValue(b, formNumber);
    });

  const record = {
    studentId: String(studentId),
    formNumber,

    bestGrades: bestSix
      .map(row => row.grading.grade)
      .sort((a, b) => {
        if (formNumber >= 3) return Number(a) - Number(b);

        return getRankingGradeValue(a, formNumber) -
          getRankingGradeValue(b, formNumber);
      }),

    remainingGrades,
    overallPercentage: calculateRankingPercentage(rows)
  };

  if (formNumber >= 3) {
    record.aggregate = bestSix.reduce(
      (sum, row) => sum + Number(row.grading.grade),
      0
    );
  }

  return record;
}

function calculateRankingPercentage(rows) {
  let obtained = 0;
  let maximum = 0;

  rows.forEach(row => {
    obtained += row.calculation.obtained;
    maximum += row.calculation.maximum;
  });

  return maximum > 0 ? obtained / maximum * 100 : 0;
}

function compareRankingRecords(a, b) {
  const senior = a.formNumber >= 3;

  if (senior && a.aggregate !== b.aggregate) {
    return a.aggregate - b.aggregate;
  }

  if (senior) {
    const remainingDifference = compareGradeLists(
      a.remainingGrades,
      b.remainingGrades,
      a.formNumber
    );

    if (remainingDifference !== 0) return remainingDifference;

    const bestDifference = compareGradeLists(
      a.bestGrades,
      b.bestGrades,
      a.formNumber
    );

    if (bestDifference !== 0) return bestDifference;
  } else {
    const bestDifference = compareGradeLists(
      a.bestGrades,
      b.bestGrades,
      a.formNumber
    );

    if (bestDifference !== 0) return bestDifference;

    const remainingDifference = compareGradeLists(
      a.remainingGrades,
      b.remainingGrades,
      a.formNumber
    );

    if (remainingDifference !== 0) return remainingDifference;
  }

  return b.overallPercentage - a.overallPercentage;
}

function renderStudentPosition() {
  if (!dom.studentPosition || !selectedStudent || !selectedClass) {
    return;
  }

  const classStudents = getStudentsForClass(selectedClass);
  const totalStudents = classStudents.length;
  const currentId = String(getDatabaseId(selectedStudent));

  const rankedStudents = classStudents
    .map(buildStudentRankingRecord)
    .filter(Boolean)
    .sort(compareRankingRecords);

  const currentIndex = rankedStudents.findIndex(record =>
    record.studentId === currentId
  );

  if (currentIndex === -1) {
    dom.studentPosition.textContent =
      "Not ranked / " + totalStudents;
    return;
  }

  let position = 1;

  for (let i = 1; i <= currentIndex; i++) {
    if (
      compareRankingRecords(
        rankedStudents[i - 1],
        rankedStudents[currentIndex]
      ) !== 0
    ) {
      position = i + 1;
    }
  }

  dom.studentPosition.textContent =
    position + "/" + totalStudents;
}

/* =========================================================
   SAVE RESULTS
========================================================= */

async function saveResults(showMessage = true) {
  if (!selectedStudent) {
    if (showMessage) {
      showSaveMessage("No student has been selected.", "error");
    }

    return false;
  }

  if (!dom.resultsEntryBody || !dom.saveResultsBtn) {
    if (showMessage) {
      showSaveMessage(
        "The results entry form could not be found.",
        "error"
      );
    }

    return false;
  }

  const rows = Array.from(
    dom.resultsEntryBody.querySelectorAll("tr[data-subject-id]")
  );

  if (!rows.length) {
    if (showMessage) {
      showSaveMessage("There are no subjects to save.", "error");
    }

    return false;
  }

  dom.saveResultsBtn.disabled = true;
  dom.saveResultsBtn.textContent = "Saving...";

  try {
    const studentId = getDatabaseId(selectedStudent);
    const records = [];

    for (const row of rows) {
      const subjectId = row.dataset.subjectId;
      const subject = findSubjectById(subjectId);

      if (!subject) {
        throw new Error("A subject could not be found. Refresh the page and try again.");
      }

      const papers = getPaperStructure(subject, selectedStudent);

      const inputs = Array.from(
        row.querySelectorAll(".paper-mark-input")
      );

      const values = [];
      let invalid = false;
      let hasAnyMark = false;

      inputs.forEach((input, index) => {
        const raw = input.value.trim();

        if (raw === "") {
          values.push(null);
          return;
        }

        hasAnyMark = true;

        const value = Number(raw);

        if (
          !Number.isFinite(value) ||
          value < 0 ||
          value > papers[index].max
        ) {
          invalid = true;
          input.classList.add("invalid");
          values.push(null);
        } else {
          input.classList.remove("invalid");
          values.push(value);
        }
      });

      if (invalid) {
        throw new Error(
          "One or more paper marks are invalid. Check the maximum mark for each paper."
        );
      }

      if (!hasAnyMark) continue;

      if (values.some(value =>
        value === null || value === undefined
      )) {
        throw new Error(
          "Please enter marks for every paper before saving the subject."
        );
      }

      const calculation = calculateSubjectPercentage(papers, values);

      if (calculation.percentage === null) {
        throw new Error("Could not calculate the subject percentage.");
      }

      const grading = getSubjectGrading(
        calculation.percentage,
        selectedStudent
      );

      records.push({
        student_id: studentId,
        subject_id: subjectId,

        // Required by the existing results table.
        subject: getSubjectName(subject),

        mark: calculation.percentage,
        grade: grading ? grading.grade : null,
        remark: grading ? grading.remark : "",
        paper_marks: values,

        academic_year: selectedAcademicYear,
        term: selectedTerm,
        assessment_type: selectedAssessmentType
      });
    }

    if (!records.length) {
      if (showMessage) {
        throw new Error(
          "Enter at least one subject's marks before saving."
        );
      }

      await loadStudentResults();
      return true;
    }

    await upsertResults(records);
    await loadStudentResults();

    // The database trigger may withdraw released results after a change.
    await loadReleaseStatus();

    if (showMessage) {
      showSaveMessage("Results saved successfully.", "success");
      hideResultsEntry();
    }

    return true;
  } catch (error) {
    console.error("Save results error:", error);

    if (showMessage) {
      showSaveMessage(getErrorMessage(error), "error");
    }

    return false;
  } finally {
    dom.saveResultsBtn.disabled = false;
    dom.saveResultsBtn.textContent = "Save Results";
  }
}

async function upsertResults(records) {
  const { data, error } = await db
    .from("results")
    .upsert(records, {
      onConflict:
        "student_id,subject_id,academic_year,term,assessment_type"
    })
    .select();

  if (error) {
    console.error("Results upsert failed:", error);
    throw error;
  }

  return data;
}

/* =========================================================
   OVERALL NAVIGATION
========================================================= */

async function openStudentOverall(student) {
  selectedStudent = student;

  try {
    await loadStudentResults();
  } catch (error) {
    console.error(error);
    showGlobalMessage(getErrorMessage(error), "error");
    return;
  }

  renderOverallResults();
  showView("overall");
}

function showClasses() {
  showView("classes");
}

function showStudents() {
  if (selectedClass) renderStudents();
  showView("students");
}

function showEntry() {
  if (selectedStudent) {
    renderEntryStudentInformation();
    renderResultEntry();
  }

  showView("entry");
}

function showOverall() {
  renderOverallResults();
  showView("overall");
}

function showView(view) {
  [
    dom.classesView,
    dom.studentsView,
    dom.entryView,
    dom.overallView
  ].forEach(element => {
    element?.classList.add("hidden");
  });

  const views = {
    classes: dom.classesView,
    students: dom.studentsView,
    entry: dom.entryView,
    overall: dom.overallView
  };

  views[view]?.classList.remove("hidden");

  updateReleasePanelVisibility(view);

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}

/* =========================================================
   MESSAGES
========================================================= */

function showSaveMessage(message, type) {
  if (!dom.saveMessage) return;

  dom.saveMessage.textContent = message;
  dom.saveMessage.className = "save-message " + type;
  dom.saveMessage.classList.remove("hidden");
}

function showGlobalMessage(message, type) {
  if (!dom.globalMessage) return;

  clearTimeout(globalMessageTimer);

  dom.globalMessage.textContent = message;
  dom.globalMessage.className = "global-message " + type;
  dom.globalMessage.classList.remove("hidden");

  globalMessageTimer = setTimeout(() => {
    dom.globalMessage.classList.add("hidden");
  }, 5000);
}

/* =========================================================
   DOWNLOAD PDF
========================================================= */

function downloadResult() {
  if (typeof html2pdf === "undefined") {
    showGlobalMessage("PDF library could not be loaded.", "error");
    return;
  }

  const result = document.getElementById("printableResult");

  if (!result) {
    showGlobalMessage(
      "Printable results section was not found.",
      "error"
    );
    return;
  }

  const actions = result.querySelector(".results-actions");

  const studentName =
    document.getElementById("studentName")?.textContent.trim() || "Student";

  const safeName = studentName
    .replace(/[^a-z0-9]/gi, "-")
    .replace(/-+/g, "-");

  const fileName = (safeName || "Student") + "-Result.pdf";

  if (actions) actions.style.display = "none";

  const original = {
    width: result.style.width,
    margin: result.style.margin,
    boxSizing: result.style.boxSizing
  };

  result.style.width = "190mm";
  result.style.margin = "0 auto";
  result.style.boxSizing = "border-box";

  const restore = () => {
    result.style.width = original.width;
    result.style.margin = original.margin;
    result.style.boxSizing = original.boxSizing;

    if (actions) actions.style.display = "";
  };

  showGlobalMessage("Preparing PDF...", "success");

  html2pdf().set({
    margin: [10, 10, 10, 10],
    filename: fileName,
    image: {type: "jpeg", quality: 0.98},
    html2canvas: {
      scale: 2,
      useCORS: true,
      scrollX: 0,
      scrollY: 0
    },
    jsPDF: {
      unit: "mm",
      format: "a4",
      orientation: "portrait"
    },
    pagebreak: {
      mode: ["css", "legacy"],
      avoid: ["tr", ".overall-result"]
    }
  }).from(result).save()
    .then(() => {
      restore();
      showGlobalMessage(
        "Results PDF created successfully.",
        "success"
      );
    })
    .catch(error => {
      console.error("PDF error:", error);
      restore();
      showGlobalMessage("Could not create the PDF.", "error");
    });
  
}

/* =========================================================
   OFFICIAL RESULT DETAILS, PRINT AND EMAIL
========================================================= */


function ensureOfficialResultElements() {
  const result = document.getElementById("printableResult");
  if (!result) return;

  // =======================================================
  // ACADEMIC INFORMATION
  // =======================================================

  let metadata = document.getElementById("fcaOfficialResultMeta");

  if (!metadata) {
    metadata = document.createElement("section");
    metadata.id = "fcaOfficialResultMeta";
  }

  metadata.innerHTML = `
    <div class="fca-result-meta-grid">
      <div>
        <span>ACADEMIC YEAR</span>
        <strong>${escapeHtml(selectedAcademicYear)}</strong>
      </div>

      <div>
        <span>TERM</span>
        <strong>${escapeHtml(selectedTerm)}</strong>
      </div>

      <div>
        <span>ASSESSMENT</span>
        <strong>${escapeHtml(selectedAssessmentType)}</strong>
      </div>
    </div>
  `;

  // Place academic information immediately after
  // Full Name, Student ID and Class, before Gender.
  if (dom.studentGender) {
    const genderContainer = dom.studentGender.parentElement;

    if (genderContainer && genderContainer.parentElement) {
      genderContainer.parentElement.insertBefore(
        metadata,
        genderContainer
      );
    } else {
      result.insertBefore(metadata, result.firstChild);
    }
  } else {
    result.insertBefore(metadata, result.firstChild);
  }

  // =======================================================
  // OFFICIAL SCHOOL FOOTER
  // =======================================================

  let footer = document.getElementById("fcaOfficialResultFooter");

  if (!footer) {
    footer = document.createElement("footer");
    footer.id = "fcaOfficialResultFooter";
  }

  footer.innerHTML = `
    <div class="fca-footer-school">
      FIRST CLASS ACADEMY
    </div>

    <div class="fca-footer-motto">
      SKILLS KNOWLEDGE INNOVATION
    </div>

    <p>OFFICIAL STUDENT RESULTS</p>

    <small>
      This document represents the academic results recorded
      by First Class Academy for the assessment indicated above.
    </small>

    <small class="fca-footer-warning">
      Any alteration or unauthorised reproduction of this
      document is not permitted.
    </small>
  `;

  // =======================================================
  // ACTION BUTTONS
  // =======================================================

  let actions = result.querySelector(".results-actions");

  if (!actions) {
    actions = document.createElement("div");
    actions.className = "results-actions";
  }

  let downloadButton = document.getElementById("downloadPdfBtn");

  if (!downloadButton) {
    downloadButton = document.createElement("button");
    downloadButton.id = "downloadPdfBtn";
    downloadButton.type = "button";
    downloadButton.addEventListener("click", downloadResult);
  }

  downloadButton.textContent = "Download Results PDF";
  downloadButton.className = "secondary-button";

  let backButton = document.getElementById("backToStudentsBtn");

  if (!backButton) {
    backButton = document.createElement("button");
    backButton.id = "backToStudentsBtn";
    backButton.type = "button";
    backButton.addEventListener("click", showStudents);
  }

  backButton.textContent = "Back to Students";
  backButton.className = "secondary-button";

  let printButton = document.getElementById("printResultBtn");

  if (!printButton) {
    printButton = document.createElement("button");
    printButton.id = "printResultBtn";
    printButton.type = "button";
    printButton.addEventListener("click", printResult);
  }

  printButton.textContent = "Print Result";
  printButton.className = "secondary-button";

  let emailButton = document.getElementById("emailSummaryBtn");

  if (!emailButton) {
    emailButton = document.createElement("button");
    emailButton.id = "emailSummaryBtn";
    emailButton.type = "button";
    emailButton.addEventListener("click", emailResultSummary);
  }

  emailButton.textContent = "Email Summary";
  emailButton.className = "secondary-button";

  // Exact requested button order.
  actions.replaceChildren(
    downloadButton,
    printButton,
    emailButton,
    backButton
  );

  // Footer comes after Overall Results.
  // Buttons come after the official footer.
  result.appendChild(footer);
  result.appendChild(actions);

  addOfficialResultStyles();
}


/* =========================================================
   PRINT RESULT
========================================================= */

function printResult() {
  const result = document.getElementById("printableResult");

  if (!result) {
    showGlobalMessage(
      "Printable results section was not found.",
      "error"
    );
    return;
  }

  ensureOfficialResultElements();

  window.print();
}

/* =========================================================
   EMAIL RESULT SUMMARY
========================================================= */

function emailResultSummary() {
  if (!selectedStudent) {
    showGlobalMessage("No student has been selected.", "error");
    return;
  }

  const studentName = getStudentName(selectedStudent);
  const studentId = getStudentId(selectedStudent);
  const className = getClassName(selectedClass);

  const overallResult =
    document.getElementById("overallResult")?.textContent.trim() ||
    "Not available";

  const overallDetails =
    document.getElementById("overallResultDetails")?.textContent.trim() ||
    "";

  const position =
    document.getElementById("studentPosition")?.textContent.trim() ||
    "Not available";

  const rows = Array.from(
    document.querySelectorAll("#overallResultsBody tr")
  );

  const subjectLines = rows.map(row => {
    const cells = Array.from(row.querySelectorAll("td"));

    if (cells.length < 6) return "";

    return [
      cells[1].textContent.trim(),
      "Mark: " + cells[2].textContent.trim(),
      "Position: " + cells[3].textContent.trim(),
      "Grade: " + cells[4].textContent.trim(),
      "Remark: " + cells[5].textContent.trim()
    ].join(" | ");
  }).filter(Boolean);

  const releaseStatus = !releaseStatusAvailable
    ? "Unable to verify"
    : resultsAreReleased
      ? "Released"
      : "Not Released";

  const subjectSummary = subjectLines.length
    ? subjectLines.join("\n")
    : "No subject results are available.";

  const emailSubject =
    "FCA Academic Results - " + studentName;

  const emailBody = `
FIRST CLASS ACADEMY
SKILLS KNOWLEDGE INNOVATION

STUDENT RESULTS SUMMARY

Student Name: ${studentName}
Student ID: ${studentId}
Class: ${className}

ACADEMIC INFORMATION
Academic Year: ${selectedAcademicYear}
Term Number: ${String(selectedTerm).replace(/\D/g, "")}
Assessment Type: ${selectedAssessmentType}
Assessment Status: ${releaseStatus}

SUBJECT RESULTS
${subjectSummary}

OVERALL RESULT
${overallResult}
${overallDetails}

Class Position: ${position}

OFFICIAL NOTICE
This summary reflects the results recorded in the
First Class Academy Results Management System.

FIRST CLASS ACADEMY
SKILLS KNOWLEDGE INNOVATION
  `.trim();

  const mailto =
    "mailto:?subject=" +
    encodeURIComponent(emailSubject) +
    "&body=" +
    encodeURIComponent(emailBody);

  window.location.href = mailto;
}

/* =========================================================
   OFFICIAL RESULT STYLES
========================================================= */


function addOfficialResultStyles() {
  if (document.getElementById("fcaOfficialResultStyles")) return;

  const style = document.createElement("style");
  style.id = "fcaOfficialResultStyles";

  style.textContent = `
    #fcaOfficialResultMeta {
      grid-column: 1 / -1;
      width: 100%;
      margin: 8px 0;
      padding: 12px;
      border: 1px solid #d8c9cc;
      border-radius: 8px;
      background: #fff;
      color: #222;
      box-sizing: border-box;
    }

    .fca-result-meta-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
    }

    .fca-result-meta-grid > div {
      display: flex;
      flex-direction: column;
      gap: 5px;
      padding: 10px;
      background: #f8f5f5;
      border-radius: 5px;
    }

    .fca-result-meta-grid span {
      font-size: 11px;
      font-weight: 700;
      color: #666;
    }

    .fca-result-meta-grid strong {
      font-size: 13px;
      color: #3e0714;
    }

    #fcaOfficialResultFooter {
      margin-top: 25px;
      padding: 20px 12px;
      text-align: center;
      border-top: 2px solid #3e0714;
      color: #333;
      page-break-inside: avoid;
      break-inside: avoid;
    }

    .fca-footer-school {
      font-size: 19px;
      font-weight: 900;
      letter-spacing: 1.5px;
      color: #3e0714;
    }

    .fca-footer-motto {
      margin-top: 5px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 2px;
    }

    #fcaOfficialResultFooter p {
      margin: 12px 0;
      font-size: 13px;
      font-weight: 800;
      letter-spacing: 1px;
    }

    #fcaOfficialResultFooter small {
      display: block;
      margin-top: 7px;
      font-size: 10px;
      line-height: 1.6;
    }

    #fcaOfficialResultFooter .fca-footer-warning {
      font-style: italic;
    }

    .results-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 20px;
      padding: 15px 0;
    }

    .results-actions button {
      flex: 1 1 150px;
      min-height: 42px;
      padding: 10px 16px;
      border: none;
      border-radius: 6px;
      background: #3e0714;
      color: #fff;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }

    .results-actions button:hover {
      opacity: 0.9;
    }

    @media (max-width: 600px) {
      .fca-result-meta-grid {
        grid-template-columns: 1fr;
      }

      .results-actions {
        flex-direction: column;
      }

      .results-actions button {
        width: 100%;
      }
    }

    @media print {
      @page {
        size: A4 portrait;
        margin: 12mm;
      }

      body * {
        visibility: hidden !important;
      }

      #printableResult,
      #printableResult * {
        visibility: visible !important;
      }

      #printableResult {
        position: absolute !important;
        left: 0 !important;
        top: 0 !important;
        width: 100% !important;
        margin: 0 !important;
        padding: 0 !important;
        background: #fff !important;
        color: #000 !important;
      }

      #printableResult .results-actions {
        display: none !important;
      }

      #printableResult tr,
      #fcaOfficialResultFooter,
      #fcaOfficialResultMeta {
        page-break-inside: avoid;
        break-inside: avoid;
      }

      #fcaOfficialResultMeta,
      #fcaOfficialResultFooter {
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
    }
  `;

  document.head.appendChild(style);
}



/* =========================================================
   HELPERS
========================================================= */

function findSubjectById(subjectId) {
  return allSubjects.find(subject =>
    String(getDatabaseId(subject)) === String(subjectId)
  );
}

function getStudentsForClass(classItem) {
  if (!classItem) return [];

  const classId = getDatabaseId(classItem);
  const formNumber = classItem.form_number;

  return allStudents.filter(student => {
    if (
      student.class_id !== undefined &&
      student.class_id !== null
    ) {
      return String(student.class_id) === String(classId);
    }

    if (
      student.form_number !== undefined &&
      student.form_number !== null
    ) {
      return String(student.form_number) === String(formNumber);
    }

    if (student.class_name) {
      return String(student.class_name).toLowerCase() ===
        String(getClassName(classItem)).toLowerCase();
    }

    return false;
  });
}

function getClassName(item) {
  if (!item) return "Class";

  return item.class_name ||
    item.name ||
    (item.form_number ? "Form " + item.form_number : "Class");
}

function getClassCode(item) {
  return item ? (item.class_code || item.code || "") : "";
}

function getClassFormLabel(item) {
  return item && item.form_number
    ? "FORM " + item.form_number
    : "CLASS";
}

function getClassInitial(item) {
  return item && item.form_number
    ? String(item.form_number)
    : "C";
}

function getStudentName(student) {
  if (!student) return "Student";

  if (student.full_name) return student.full_name;

  const combined = (
    (student.first_name || "") + " " +
    (student.last_name || "")
  ).trim();

  return combined || student.name || "Student";
}

function getStudentId(student) {
  if (!student) return "—";

  return student.student_number ||
    student.student_id ||
    student.admission_number ||
    student.registration_number ||
    student.id ||
    "—";
}

function getStudentGender(student) {
  return student ? (student.gender || "—") : "—";
}

function getStudentFormNumber(student) {
  if (!student) return null;

  const value =
    student.form_number ??
    student.form ??
    student.class_form;

  if (value === null || value === undefined || value === "") {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : null;
}

function getEffectiveFormNumber(student) {
  const studentForm = getStudentFormNumber(student);

  if (studentForm !== null) return studentForm;

  const classForm = getStudentFormNumber(selectedClass);

  return classForm !== null ? classForm : 1;
}

function getSubjectFormNumber(subject) {
  if (!subject) return null;

  const value =
    subject.form_number ??
    subject.form ??
    subject.class_form;

  if (value === null || value === undefined || value === "") {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : null;
}

function getSubjectName(subject) {
  if (!subject) return "Subject";

  return subject.subject_name ||
    subject.name ||
    subject.title ||
    "Subject";
}

function getDatabaseId(record) {
  if (!record) return null;

  return record.id ??
    record.student_id ??
    record.subject_id ??
    null;
}

function romanNumber(number) {
  const values = [
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"]
  ];

  let result = "";
  let value = Number(number);

  values.forEach(item => {
    while (value >= item[0]) {
      result += item[1];
      value -= item[0];
    }
  });

  return result;
}

function escapeHtml(value) {
  if (value === null || value === undefined) return "";

  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeAttribute(value) {
  return value === null || value === undefined
    ? ""
    : escapeHtml(String(value));
}

function getInitials(name) {
  const words = String(name)
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (!words.length) return "ST";

  if (words.length === 1) {
    return words[0].substring(0, 2).toUpperCase();
  }

  return (
    words[0][0] +
    words[words.length - 1][0]
  ).toUpperCase();
}

function getErrorMessage(error) {
  if (!error) return "An unexpected error occurred.";

  return error.message ||
    error.error_description ||
    String(error);
}

function updateReleasePanelVisibility(view) {
  const panel = dom.resultsReleasePanel;

  if (!panel) return;

  // Show the single release panel only on the main Results page.
  panel.hidden = view !== "classes";
}
