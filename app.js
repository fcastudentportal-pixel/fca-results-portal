
"use strict";

document.addEventListener("DOMContentLoaded", () => {
  const db = window.fcaSupabase;
  const $ = id => document.getElementById(id);

  const loginView = $("loginView");
  const portalView = $("portalView");
  const form = $("studentLoginForm");
  const idInput = $("studentId");
  const passInput = $("studentPassword");
  const resultsTable = $("resultsTable");
  const tbody = resultsTable?.querySelector("tbody");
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

  let selectedAcademicYear = currentYear;
  let selectedTerm = "Term 1";
  let selectedAssessmentType = "Continuous Assessment";

  let allSubjects = [];
  let allSubjectPapers = [];
  let allStudents = [];
  let allResults = [];

  let selectedStudent = null;
  let currentStudentResults = [];

  /* =========================================================
     DEFAULT PAPER STRUCTURES
     Same fallback structures as Results Management.
  ========================================================= */

  const DEFAULT_PAPER_STRUCTURES = {
    English: {
      junior: [
        { name: "Paper I", max: 50 },
        { name: "Paper II", max: 50 }
      ],
      senior: [
        { name: "Paper I", max: 70 },
        { name: "Paper II", max: 60 },
        { name: "Paper III", max: 70 }
      ]
    },

    Chichewa: {
      junior: [
        { name: "Paper I", max: 50 },
        { name: "Paper II", max: 50 }
      ],
      senior: [
        { name: "Paper I", max: 70 },
        { name: "Paper II", max: 60 },
        { name: "Paper III", max: 70 }
      ]
    },

    Mathematics: {
      junior: [{ name: "Paper I", max: 100 }],
      senior: [
        { name: "Paper I", max: 100 },
        { name: "Paper II", max: 100 }
      ]
    },

    Geography: {
      junior: [{ name: "Paper I", max: 100 }],
      senior: [
        { name: "Paper I", max: 100 },
        { name: "Paper II", max: 100 }
      ]
    },

    Biology: {
      junior: [{ name: "Paper I", max: 100 }],
      senior: [
        { name: "Paper I", max: 100 },
        { name: "Paper II", max: 40 }
      ]
    },

    Agriculture: {
      junior: [{ name: "Paper I", max: 100 }],
      senior: [
        { name: "Paper I", max: 100 },
        { name: "Paper II", max: 40 }
      ]
    },

    Chemistry: {
      junior: [{ name: "Paper I", max: 100 }],
      senior: [
        { name: "Paper I", max: 100 },
        { name: "Paper II", max: 40 }
      ]
    },

    Physics: {
      junior: [{ name: "Paper I", max: 100 }],
      senior: [
        { name: "Paper I", max: 100 },
        { name: "Paper II", max: 40 }
      ]
    },

    History: {
      junior: [{ name: "Paper I", max: 100 }],
      senior: [
        { name: "Paper I", max: 50 },
        { name: "Paper II", max: 120 }
      ]
    },

    "Bible Knowledge": {
      junior: [{ name: "Paper I", max: 100 }],
      senior: [
        { name: "Paper I", max: 50 },
        { name: "Paper II", max: 120 }
      ]
    },

    "Social Studies": {
      junior: [{ name: "Paper I", max: 100 }],
      senior: [
        { name: "Paper I", max: 50 },
        { name: "Paper II", max: 100 }
      ]
    },

    "Life Skills": {
      junior: [{ name: "Paper I", max: 100 }],
      senior: [
        { name: "Paper I", max: 50 },
        { name: "Paper II", max: 100 }
      ]
    }
  };

  /* =========================================================
     PASSWORD VISIBILITY
  ========================================================= */

  if (togglePassword && passInput) {
    togglePassword.addEventListener("click", () => {
      const show = passInput.type === "password";

      passInput.type = show ? "text" : "password";

      togglePassword.classList.toggle("is-visible", show);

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
     GENERAL HELPERS
  ========================================================= */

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

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function hasValue(value) {
    return value !== undefined &&
      value !== null &&
      value !== "";
  }

  function val(object, keys, fallback = "—") {
    for (const key of keys) {
      if (object && hasValue(object[key])) {
        return object[key];
      }
    }

    return fallback;
  }

  function parseJson(value, fallback = null) {
    if (typeof value !== "string") return value ?? fallback;

    try {
      return JSON.parse(value);
    } catch {
      return fallback;
    }
  }

  function getDatabaseId(record) {
    if (!record) return null;

    return record.id ??
      record.student_id ??
      record.subject_id ??
      null;
  }

  function getSubjectName(subject) {
    if (!subject) return "Subject";

    return subject.subject_name ||
      subject.name ||
      subject.title ||
      subject.subject ||
      "Subject";
  }

  function getStudentName(student) {
    return student?.full_name ||
      student?.name ||
      student?.student_name ||
      "Student";
  }

  function getStudentFormNumber(student) {
    if (!student) return null;

    const value =
      student.form_number ??
      student.form ??
      student.class_form ??
      null;

    const number = Number(value);

    return Number.isFinite(number) && number >= 1 && number <= 4
      ? number
      : null;
  }

  function getEffectiveFormNumber(student) {
    return getStudentFormNumber(student) || 1;
  }

  function getSubjectFormNumber(subject) {
    if (!subject) return null;

    const value =
      subject.form_number ??
      subject.form ??
      null;

    const number = Number(value);

    return Number.isFinite(number) ? number : null;
  }

  function normaliseAssessment(value) {
    const text = String(value ?? "")
      .trim()
      .toLowerCase()
      .replace(/[_\s]+/g, "-");

    if (
      text === "continuous-assessment" ||
      text === "continuous-assessments"
    ) {
      return "Continuous Assessment";
    }

    if (text === "mid-term" || text === "midterm") {
      return "Mid-Term";
    }

    if (
      text === "end-of-term" ||
      text === "end-term" ||
      text === "endterm"
    ) {
      return "End-of-Term";
    }

    return String(value ?? "").trim();
  }

  function normaliseTerm(value) {
    const match = String(value ?? "")
      .trim()
      .match(/^term\s*([123])$/i);

    return match ? `Term ${match[1]}` : "";
  }

  function isSelectedAssessment(result) {
    return (
      Number(result.academic_year) === Number(selectedAcademicYear) &&
      normaliseTerm(result.term) === selectedTerm &&
      normaliseAssessment(result.assessment_type) === selectedAssessmentType
    );
  }

  function rowsOf(payload) {
    if (Array.isArray(payload?.results)) return payload.results;
    if (Array.isArray(payload?.student_results)) return payload.student_results;
    if (Array.isArray(payload?.data)) return payload.data;

    return [];
  }

  function normalisePayload(payload) {
    let value = payload;

    if (Array.isArray(value) && value.length === 1) {
      value = value[0];
    }

    if (typeof value === "string") {
      try {
        value = JSON.parse(value);
      } catch {
        throw new Error("The results service returned invalid data.");
      }
    }

    if (Array.isArray(value)) {
      throw new Error(
        "The results service returned an unexpected response. " +
        "Please contact the school office."
      );
    }

    if (!value || typeof value !== "object") {
      throw new Error("No valid results response was received.");
    }

    return value;
  }

  function formNo(student) {
    const number = getStudentFormNumber(student);

    if (number) return number;

    const className = String(
      val(student, ["class_name", "class"], "")
    );

    const match =
      className.match(/(?:form|f)\s*([1-4])/i) ||
      className.match(/\b([1-4])\b/);

    return match ? Number(match[1]) : "—";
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
      host.className = "assessment-controls";

      host.style.cssText =
        "display:grid;gap:10px;margin:12px 0;text-align:left;";

      const passwordLabel = passInput?.closest("label");

      if (passwordLabel) {
        passwordLabel.insertAdjacentElement("afterend", host);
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

      for (const value of definition.values) {
        select.add(new Option(value, value));
      }

      select.value = definition.values.includes(existingValue)
        ? existingValue
        : definition.defaultValue;
    }

    $("academicYear")?.setAttribute(
      "aria-label",
      "Select academic year"
    );

    $("assessmentTerm")?.setAttribute(
      "aria-label",
      "Select term"
    );

    $("assessmentType")?.setAttribute(
      "aria-label",
      "Select assessment type"
    );
  }

  function selectedAssessment() {
    const year = Number($("academicYear")?.value);
    const term = normaliseTerm($("assessmentTerm")?.value);

    const assessmentType = normaliseAssessment(
      $("assessmentType")?.value
    );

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

    return { year, term, assessmentType };
  }

  /* =========================================================
     REPORT TABLE
  ========================================================= */

  function prepareResultsTable() {
    if (!resultsTable) return;

    const headRow = resultsTable.querySelector("thead tr");

    if (headRow) {
      headRow.innerHTML = `
        <th>#</th>
        <th>Subject</th>
        <th>Percentage</th>
        <th>Subject Position</th>
        <th>Grade</th>
        <th>Classification</th>
      `;
    }
  }

  function renderEmptyResults(text) {
    if (tbody) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6">${esc(text)}</td>
        </tr>
      `;
    }

    for (const id of [
      "studentAggregate",
      "aggregateFooter",
      "studentPosition"
    ]) {
      if ($(id)) $(id).textContent = "—";
    }

    if ($("overallResult")) {
      $("overallResult").textContent = "—";
      $("overallResult").className = "result-status";
    }

    if ($("studentSubjectCount")) {
      $("studentSubjectCount").textContent = "0";
    }
  }

  /* =========================================================
     GRADING
     Exact thresholds from Results Management.
  ========================================================= */

  function getSeniorGrade(percentage) {
    const value = Number(percentage);

    if (value >= 90) {
      return {
        grade: 1,
        remark: "Pass with Distinction (Outstanding)",
        passed: true
      };
    }

    if (value >= 85) {
      return {
        grade: 2,
        remark: "Pass with Distinction (Excellent)",
        passed: true
      };
    }

    if (value >= 75) {
      return {
        grade: 3,
        remark: "Pass with Credit (Good)",
        passed: true
      };
    }

    if (value >= 65) {
      return {
        grade: 4,
        remark: "Pass with Credit (Competent)",
        passed: true
      };
    }

    if (value >= 55) {
      return {
        grade: 5,
        remark: "Pass with Credit (Satisfactory)",
        passed: true
      };
    }

    if (value >= 50) {
      return {
        grade: 6,
        remark: "Pass with Credit (Minimum Credit)",
        passed: true
      };
    }

    if (value >= 40) {
      return {
        grade: 7,
        remark: "Ordinary Pass",
        passed: true
      };
    }

    if (value >= 35) {
      return {
        grade: 8,
        remark: "Ordinary Pass",
        passed: true
      };
    }

    return {
      grade: 9,
      remark: "Fail",
      passed: false
    };
  }

  function getJuniorGrade(percentage) {
    const value = Number(percentage);

    if (value >= 85) {
      return {
        grade: "A",
        remark: "Excellent / Distinction",
        passed: true
      };
    }

    if (value >= 70) {
      return {
        grade: "B",
        remark: "Very Good",
        passed: true
      };
    }

    if (value >= 55) {
      return {
        grade: "C",
        remark: "Good",
        passed: true
      };
    }

    if (value >= 40) {
      return {
        grade: "D",
        remark: "Average / Pass",
        passed: true
      };
    }

    return {
      grade: "F",
      remark: "Fail",
      passed: false
    };
  }

  function getSubjectGrading(percentage, student) {
    if (percentage === null || percentage === undefined) {
      return null;
    }

    return getEffectiveFormNumber(student) >= 3
      ? getSeniorGrade(percentage)
      : getJuniorGrade(percentage);
  }

  /* =========================================================
     PAPER STRUCTURES
  ========================================================= */

  function extractStoredPapers(subject) {
    if (!subject) return [];

    const fields = [
      "papers",
      "paper_structure",
      "paper_marks",
      "mark_structure",
      "paper_config",
      "assessment_structure"
    ];

    for (const field of fields) {
      let value = parseJson(subject[field], null);

      if (!Array.isArray(value)) continue;

      const normalized = value.map((item, index) => {
        if (typeof item === "number") {
          return {
            name: `Paper ${index + 1}`,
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
              `Paper ${index + 1}`,
            max: Number.isFinite(max) ? max : 100
          };
        }

        return null;
      }).filter(Boolean);

      if (normalized.length) return normalized;
    }

    return [];
  }

  function getPaperStructure(subject, student) {
    if (!subject || !student) return [];

    const subjectId = getDatabaseId(subject);

    const normalize = value =>
      String(value || "").trim().toLowerCase();

    const subjectConfigurations = allSubjectPapers.filter(paper =>
      String(paper.subject_id) === String(subjectId)
    );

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

    if (subjectConfigurations.length > 0) {
      return [];
    }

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

  function getExistingPaperValues(result, papers) {
    if (!result) return papers.map(() => "");

    for (const field of [
      "paper_marks",
      "papers",
      "marks_by_paper",
      "paper_results",
      "paper_scores"
    ]) {
      const value = parseJson(result[field], null);

      if (value === null || value === undefined) continue;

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
            if (value[key] !== undefined) {
              const item = value[key];

              if (item && typeof item === "object") {
                return item.mark ?? item.value ?? "";
              }

              return item;
            }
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
      return {
        obtained,
        maximum,
        percentage: null
      };
    }

    return {
      obtained,
      maximum,
      percentage: maximum > 0
        ? Math.round(obtained / maximum * 100)
        : 0
    };
  }

  /* =========================================================
     STUDENT SUBJECT ASSIGNMENTS
  ========================================================= */

  function extractStudentSubjectIds(student) {
    for (const field of [
      "subject_ids",
      "subjects",
      "selected_subjects",
      "subjects_taken"
    ]) {
      let value = student?.[field];

      if (value === null || value === undefined) continue;

      value = parseJson(value, value);

      if (typeof value === "string") {
        value = value.split(",")
          .map(item => item.trim())
          .filter(Boolean);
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

      const subjectName = getSubjectName(subject)
        .trim()
        .toLowerCase();

      return selectedValues.some(value => {
        if (value && typeof value === "object") {
          const valueId = value.id || value.subject_id;

          const valueName =
            value.subject_name ||
            value.name ||
            value.subject;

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

        if (
          subjectId &&
          String(value) === String(subjectId)
        ) {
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

  function findSavedResult(student, subject, results) {
    const studentId = getDatabaseId(student);
    const subjectId = getDatabaseId(subject);

    const subjectName = getSubjectName(subject)
      .trim()
      .toLowerCase();

    return results.find(result => {
      if (String(result.student_id) !== String(studentId)) {
        return false;
      }

      if (!isSelectedAssessment(result)) return false;

      if (
        result.subject_id !== null &&
        result.subject_id !== undefined
      ) {
        return String(result.subject_id) === String(subjectId);
      }

      return String(result.subject || "")
        .trim()
        .toLowerCase() === subjectName;
    }) || null;
  }

  /* =========================================================
     BUILD STUDENT SUBJECT RESULT ROWS
  ========================================================= */

  function buildResultRows(student, results) {
    const subjects = getSubjectsForStudent(student);

    return subjects.map(subject => {
      const result = findSavedResult(student, subject, results);

      const papers = getPaperStructure(subject, student);

      const values = getExistingPaperValues(result, papers);

      const calculation = calculateSubjectPercentage(
        papers,
        values
      );

      const grading = getSubjectGrading(
        calculation.percentage,
        student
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
  }

  /* =========================================================
     OVERALL CALCULATIONS
     Same rules as Results Management.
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
      type: "junior",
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
      return calculateSeniorOverall(resultRows);
    }

    return calculateJuniorOverall(resultRows);
  }

  /* =========================================================
     SUBJECT POSITION
     Same class and subject ranking as Results Management.
  ========================================================= */

  function getSubjectPosition(subject, currentPercentage) {
    if (!selectedStudent || !subject) return "—";

    const subjectId = getDatabaseId(subject);

    const subjectName = getSubjectName(subject)
      .trim()
      .toLowerCase();

    const eligibleStudents = allStudents.filter(student => {
      return getSubjectsForStudent(student).some(assigned => {
        const assignedId = getDatabaseId(assigned);

        if (subjectId !== null && assignedId !== null) {
          return String(assignedId) === String(subjectId);
        }

        return getSubjectName(assigned)
          .trim()
          .toLowerCase() === subjectName;
      });
    });

    const denominator = eligibleStudents.length;

    if (!denominator) return "—";

    if (
      currentPercentage === null ||
      currentPercentage === undefined ||
      !Number.isFinite(Number(currentPercentage))
    ) {
      return `—/${denominator}`;
    }

    const completedResults = [];

    eligibleStudents.forEach(student => {
      const savedResult = findSavedResult(
        student,
        subject,
        allResults
      );

      if (!savedResult) return;

      const papers = getPaperStructure(subject, student);

      const values = getExistingPaperValues(
        savedResult,
        papers
      );

      const calculation = calculateSubjectPercentage(
        papers,
        values
      );

      let percentage = calculation.percentage;

      // This fallback is used by the management subject-position
      // calculation when a stored mark exists but paper marks
      // cannot be reconstructed.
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
        studentId: String(getDatabaseId(student)),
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

    if (!currentRecord) return `—/${denominator}`;

    return `${rank}/${denominator}`;
  }

  /* =========================================================
     CLASS POSITION
     Exact ranking and tie-break rules from management.
  ========================================================= */

  function getRankingGradeValue(grade, formNumber) {
    if (formNumber >= 3) {
      const value = Number(grade);

      return Number.isFinite(value) ? value : 99;
    }

    const order = {
      A: 1,
      B: 2,
      C: 3,
      D: 4,
      F: 5
    };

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

  function calculateRankingPercentage(rows) {
    let obtained = 0;
    let maximum = 0;

    rows.forEach(row => {
      obtained += row.calculation.obtained;
      maximum += row.calculation.maximum;
    });

    return maximum > 0
      ? obtained / maximum * 100
      : 0;
  }

  function buildStudentRankingRecord(student) {
    const formNumber = getEffectiveFormNumber(student);

    const subjects = getSubjectsForStudent(student);

    const studentId = getDatabaseId(student);

    if (!subjects.length || studentId === null) {
      return null;
    }

    const savedResults = allResults.filter(result =>
      String(result.student_id) === String(studentId) &&
      isSelectedAssessment(result)
    );

    const rows = subjects.map(subject => {
      const saved = findSavedResult(
        student,
        subject,
        savedResults
      );

      const papers = getPaperStructure(subject, student);

      const values = getExistingPaperValues(saved, papers);

      const calculation = calculateSubjectPercentage(
        papers,
        values
      );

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
          return Number(a.grading.grade) -
            Number(b.grading.grade);
        }

        return getRankingGradeValue(
          a.grading.grade,
          formNumber
        ) - getRankingGradeValue(
          b.grading.grade,
          formNumber
        );
      })
      .slice(0, 6);

    const bestIds = new Set(
      bestSix.map(row =>
        String(getDatabaseId(row.subject))
      )
    );

    const remainingGrades = rows
      .filter(row =>
        !bestIds.has(String(getDatabaseId(row.subject)))
      )
      .map(row => row.grading.grade)
      .sort((a, b) => {
        if (formNumber >= 3) {
          return Number(a) - Number(b);
        }

        return getRankingGradeValue(a, formNumber) -
          getRankingGradeValue(b, formNumber);
      });

    const record = {
      studentId: String(studentId),
      formNumber,

      bestGrades: bestSix
        .map(row => row.grading.grade)
        .sort((a, b) => {
          if (formNumber >= 3) {
            return Number(a) - Number(b);
          }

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

      if (remainingDifference !== 0) {
        return remainingDifference;
      }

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

      if (remainingDifference !== 0) {
        return remainingDifference;
      }
    }

    return b.overallPercentage - a.overallPercentage;
  }

  function calculateStudentPosition() {
    const totalStudents = allStudents.length;

    if (!selectedStudent || !totalStudents) {
      return "—";
    }

    const currentId = String(getDatabaseId(selectedStudent));

    const rankedStudents = allStudents
      .map(buildStudentRankingRecord)
      .filter(Boolean)
      .sort(compareRankingRecords);

    const currentIndex = rankedStudents.findIndex(record =>
      record.studentId === currentId
    );

    if (currentIndex === -1) {
      return `Not ranked / ${totalStudents}`;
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

    return `${position}/${totalStudents}`;
  }

  /* =========================================================
     LOAD DATA RETURNED BY THE RPC
  ========================================================= */

  function prepareClassData(payload, student) {
    allSubjects = Array.isArray(payload.subjects_catalog)
      ? payload.subjects_catalog
      : [];

    allSubjectPapers = Array.isArray(payload.subject_papers)
      ? payload.subject_papers
      : [];

    currentStudentResults = rowsOf(payload);

    const rawClassStudents = Array.isArray(payload.class_students)
      ? payload.class_students
      : [];

    allStudents = [];
    allResults = [...currentStudentResults];

    rawClassStudents.forEach(item => {
      // Supports either a direct student object or an object
      // containing separate student and results properties.
      const peer = item.student || item.profile || item;

      if (!peer || typeof peer !== "object") return;

      allStudents.push(peer);

      const peerResults = Array.isArray(item.results)
        ? item.results
        : Array.isArray(item.student_results)
          ? item.student_results
          : [];

      peerResults.forEach(result => {
        allResults.push(result);
      });
    });

    const currentId = String(getDatabaseId(student));

    const alreadyIncluded = allStudents.some(peer =>
      String(getDatabaseId(peer)) === currentId
    );

    if (!alreadyIncluded) {
      allStudents.push(student);
    }

    // Remove duplicate result rows.
    const seenResults = new Set();

    allResults = allResults.filter(result => {
      const key = [
        result.id || "",
        result.student_id || "",
        result.subject_id || "",
        result.academic_year || "",
        result.term || "",
        result.assessment_type || ""
      ].join("|");

      if (seenResults.has(key)) return false;

      seenResults.add(key);
      return true;
    });

    // Keep only the selected year, term and assessment.
    allResults = allResults.filter(isSelectedAssessment);

    currentStudentResults = currentStudentResults.filter(
      isSelectedAssessment
    );
  }

  /* =========================================================
     RENDER OFFICIAL REPORT
  ========================================================= */

  function render(payload, typedId, selection) {
    const student =
      payload.student ||
      payload.student_data ||
      payload.profile ||
      null;

    if (!student || typeof student !== "object") {
      throw new Error(
        "The saved student profile was not returned. " +
        "Please contact the school office."
      );
    }

    selectedStudent = student;

    selectedAcademicYear = selection.year;
    selectedTerm = selection.term;
    selectedAssessmentType = selection.assessmentType;

    prepareClassData(payload, student);

    const formNumber = formNo(student);

    const name = val(
      student,
      ["full_name", "name", "student_name"],
      "Student"
    );

    const studentId = val(
      student,
      ["student_id", "student_number"],
      typedId
    );

    const className = val(
      student,
      ["class_name", "class"],
      formNumber !== "—" ? `Form ${formNumber}` : "—"
    );

    if ($("studentName")) {
      $("studentName").textContent = name;
    }

    if ($("studentInfo")) {
      $("studentInfo").textContent =
        `${studentId} · ${selection.year} · ` +
        `${selection.term} · ${selection.assessmentType}`;
    }

    if ($("summaryStudentId")) {
      $("summaryStudentId").textContent = studentId;
    }

    if ($("summaryClass")) {
      $("summaryClass").textContent = className;
    }

    if ($("summaryGender")) {
      $("summaryGender").textContent = val(
        student,
        ["gender"]
      );
    }

    if ($("reportYear")) {
      $("reportYear").textContent = String(selection.year);
    }

    if ($("termLabel")) {
      $("termLabel").textContent =
        `${selection.term} — ${selection.assessmentType}`;
    }

    if ($("assessmentLabel")) {
      $("assessmentLabel").textContent =
        `${selection.year} · ${selection.term} · ` +
        selection.assessmentType;
    }

    if (!tbody) return;

    const resultRows = buildResultRows(
      student,
      currentStudentResults
    );

    if ($("studentSubjectCount")) {
      $("studentSubjectCount").textContent =
        String(resultRows.length);
    }

    if (!resultRows.length) {
      renderEmptyResults(
        "No subjects or saved results were found for this student."
      );

      return;
    }

    tbody.innerHTML = resultRows.map((item, index) => {
      const percentage = item.calculation.percentage;

      const subjectPosition = getSubjectPosition(
        item.subject,
        percentage
      );

      const grade = item.grading
        ? String(item.grading.grade)
        : "—";

      const classification = item.grading
        ? item.grading.remark
        : "Not entered";

      return `
        <tr>
          <td>${index + 1}</td>

          <td>
            <strong>${esc(getSubjectName(item.subject))}</strong>
          </td>

          <td class="overall-percentage">
            ${percentage === null ? "—" : `${percentage}%`}
          </td>

          <td class="subject-position">
            ${esc(subjectPosition)}
          </td>

          <td class="overall-grade">
            ${esc(grade)}
          </td>

          <td class="overall-classification">
            ${esc(classification)}
          </td>
        </tr>
      `;
    }).join("");

    /* OVERALL RESULT */

    const overall = calculateOverall(
      resultRows,
      student
    );

    let aggregateText = "—";

    if (
      overall.type === "senior" &&
      overall.aggregate !== null &&
      overall.aggregate !== undefined
    ) {
      aggregateText = String(overall.aggregate);
    }

    if ($("studentAggregate")) {
      $("studentAggregate").textContent = aggregateText;
    }

    if ($("aggregateFooter")) {
      $("aggregateFooter").textContent = aggregateText;
    }

    let overallStatus = "FAIL";

    if (overall.type === "senior") {
      overallStatus =
        overall.valid && overall.passed
          ? "PASS"
          : "FAIL";
    } else {
      overallStatus =
        overall.valid && overall.passed
          ? "PASS"
          : "FAIL";
    }

    if ($("overallResult")) {
      $("overallResult").textContent =
        overall.type === "senior" &&
        aggregateText !== "—"
          ? `${overallStatus} - ${aggregateText} POINTS`
          : overallStatus;

      $("overallResult").className =
        "result-status " +
        (overallStatus === "PASS" ? "pass" : "fail");
    }

    /* CLASS POSITION */

    if ($("studentPosition")) {
      $("studentPosition").textContent =
        calculateStudentPosition();
    }
  }

  /* =========================================================
     FETCH RESULTS FROM SUPABASE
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
        "Unable to retrieve results. Please try again or " +
        "contact the school office."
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

      if (
        /password|student.*not found|invalid.*student/i
          .test(serverMessage)
      ) {
        throw new Error(
          "Student ID or Access Password is incorrect."
        );
      }

      throw new Error(
        serverMessage || "Results could not be retrieved."
      );
    }

    if (
      !payload.student &&
      !payload.student_data &&
      !payload.profile
    ) {
      throw new Error(
        "The server did not return a verified student profile."
      );
    }

    if (
      !Array.isArray(payload.results) &&
      !Array.isArray(payload.student_results) &&
      !Array.isArray(payload.data)
    ) {
      throw new Error(
        "The results service did not return saved subject records. " +
        "Please check the student results RPC."
      );
    }

    if (!Array.isArray(payload.class_students)) {
      console.warn(
        "The RPC did not return class_students. " +
        "Class ranking may not be available."
      );
    }

    return payload;
  }

  /* =========================================================
     INITIALISE
  ========================================================= */

  if (!db) {
    message(
      "Database connection is unavailable. " +
      "Check config.js and your internet connection."
    );

    if (submit) submit.disabled = true;

    return;
  }

  if (!form || !idInput || !passInput) {
    console.error(
      "FCA portal: Required login form elements were not found."
    );

    return;
  }

  ensureAssessmentControls();
  prepareResultsTable();

  /* =========================================================
     LOGIN AND VIEW SELECTED RESULTS
  ========================================================= */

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
      selection = selectedAssessment();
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
      const payload = await fetchResults(
        studentId,
        password,
        selection
      );

      render(payload, studentId, selection);

      sessionStorage.setItem(SESSION_KEY, studentId);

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
     PRINT REPORT CARD
  ========================================================= */

  $("printBtn")?.addEventListener("click", () => {
    window.print();
  });

  $("downloadPdfBtn")?.addEventListener("click", () => {
    window.print();
  });

  /* =========================================================
     EMAIL SUMMARY
  ========================================================= */

  $("emailBtn")?.addEventListener("click", () => {
    const studentName =
      $("studentName")?.textContent || "Student";

    const studentInfo =
      $("studentInfo")?.textContent || "";

    const subject =
      `FCA Results Summary - ${studentName}`;

    const lines = [];

    if (resultsTable) {
      const tableRows = Array.from(
        resultsTable.querySelectorAll("tbody tr")
      );

      for (const row of tableRows) {
        const cells = Array.from(row.cells).map(
          cell => cell.textContent.trim()
        );

        lines.push(cells.join(" | "));
      }
    }

    const body = [
      "FIRST CLASS ACADEMY",
      "STUDENT RESULTS SUMMARY",
      "",
      studentName,
      studentInfo,
      "",
      ...lines,
      "",
      "Aggregate: " +
        ($("studentAggregate")?.textContent || "—"),
      "Class Position: " +
        ($("studentPosition")?.textContent || "—"),
      "Overall Result: " +
        ($("overallResult")?.textContent || "—")
    ].join("\n");

    window.location.href =
      "mailto:?subject=" +
      encodeURIComponent(subject) +
      "&body=" +
      encodeURIComponent(body);
  });

  /* =========================================================
     LOGOUT
  ========================================================= */

  $("logoutBtn")?.addEventListener("click", () => {
    sessionStorage.removeItem(SESSION_KEY);

    idInput.value = "";
    passInput.value = "";

    selectedStudent = null;
    currentStudentResults = [];

    allSubjects = [];
    allSubjectPapers = [];
    allStudents = [];
    allResults = [];

    clearMessage();

    renderEmptyResults(
      "Log in to view your official results."
    );

    showPortal(false);

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  });

  /* =========================================================
     START IN LOGIN VIEW
  ========================================================= */

  sessionStorage.removeItem(SESSION_KEY);

  showPortal(false);
});
