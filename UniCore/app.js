import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getDatabase,
  ref,
  onValue,
  get,
  set,
  push,
  update,
  remove,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { firebaseConfig } from "./firebase-config.js";

document.title = "UniCore";

// Initialize separate Firebase Auth instances so account creation never signs
// the current portal user out.
const app = initializeApp(firebaseConfig),
  auth = getAuth(app),
  db = getDatabase(app);

// Shared DOM, formatting, and date helpers.
const maker = getAuth(initializeApp(firebaseConfig, "maker"));
const $ = (s) => document.querySelector(s);
const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const today = () => {
  const d = new Date();
  const offset = d.getTimezoneOffset();
  return new Date(d.getTime() - offset * 60000).toISOString().slice(0, 10);
};

// Current user, live Firebase records, and dashboard filters.
let me,
  pendingRole = null,
  students = {},
  attendance = {},
  marks = {},
  date = today(),
  query = "",
  openId = null,
  notices = {},
  teachers = {},
  dept = "",
  low = false;
const LOW = 75;
const isAdmin = () => me.role === "admin",
  isStaff = () => me.role !== "student";
const fail = (e) => alert(e.code || e.message);

// Convert a short username into the portal's email-style login identifier.
const toEmail = (v) =>
  v.trim().includes("@")
    ? v.trim().toLowerCase()
    : `${v.trim().toLowerCase()}@ssuet.portal`;

// Authenticate the selected role and report invalid credentials in the form.
$("#login-form").onsubmit = (e) => {
  e.preventDefault();
  const f = e.target;
  pendingRole = f.elements.role.value;
  signInWithEmailAndPassword(
    auth,
    toEmail(f.email.value),
    f.password.value,
  ).catch(() => {
    pendingRole = null;
    showError("Wrong username or password.");
  });
};

// Send a Firebase password reset link to the entered email or username.
$("#forgot").onclick = () => {
  const typed = $("#login-form").email.value,
    email = typed && toEmail(typed);
  if (!email) return showError("Enter your email first.");
  sendPasswordResetEmail(auth, email)
    .then(() => showError("Check your inbox for the password link."))
    .catch(() => showError("Could not send the email."));
};

// Display a sign-in or password-reset message.
function showError(t) {
  $("#login-error").textContent = t;
  $("#login-error").classList.add("visible");
}

// Load the signed-in profile and subscribe to data permitted for its role.
onAuthStateChanged(auth, async (user) => {
  if (!user) {
    $("#login").hidden = false;
    $("#app").hidden = true;
    return;
  }
  const requestedRole = pendingRole;
  pendingRole = null;
  me = (await get(ref(db, "users/" + user.uid))).val();
  if (!me || !["admin", "teacher", "student"].includes(me.role)) {
    await signOut(auth);
    return showError("This account has no access. Ask the admin.");
  }
  if (requestedRole && me.role !== requestedRole) {
    await signOut(auth);
    return showError(
      "This account does not have the selected role. Please choose the correct login type.",
    );
  }
  $("#login").hidden = true;
  $("#app").hidden = false;
  shell();

  // Keep the dashboard in sync with Firebase Realtime Database updates.
  const watch = (path, apply) =>
    onValue(
      ref(db, path),
      (s) => {
        apply(s.val());
        render();
      },
      fail,
    );
  watch("notices", (v) => (notices = v || {}));
  if (isAdmin())
    watch(
      "users",
      (v) =>
        (teachers = Object.fromEntries(
          Object.entries(v || {}).filter(([, u]) => u.role === "teacher"),
        )),
    );
  if (isStaff()) {
    watch("students", (v) => (students = v || {}));
    watch("attendance", (v) => (attendance = v || {}));
    watch("marks", (v) => (marks = v || {}));
  } else {
    const id = me.studentId;
    watch("students/" + id, (v) => (students = v ? { [id]: v } : {}));
    watch("attendance/" + id, (v) => (attendance = { [id]: v || {} }));
    watch("marks/" + id, (v) => (marks = { [id]: v || {} }));
  }
});

// Build the dashboard controls and attach the role-appropriate filters.
function shell() {
  $("#app").innerHTML =
    `<header class="topbar"><div><p class="eyebrow">${esc(me.role)}</p><h1>Welcome, ${esc(me.name)}</h1></div>
  <div class="topbar-actions">${isStaff() ? '<button class="button button-primary" data-act="add">+ Student</button>' : ""}${isAdmin() ? '<button class="button button-secondary" data-act="teacher">+ Teacher</button>' : ""}<button class="button button-secondary" data-act="logout">Log out</button></div></header>
  ${isStaff() ? `<section class="content-section"><label>Search <input id="search" type="search"></label> <label>Attendance date <input id="date" type="date" value="${date}" max="${today()}"></label> <label>Department <select id="dept"></select></label> <label><input id="low" type="checkbox"> Below ${LOW}%</label> <button class="button button-secondary" data-act="all">Show Un-marked Attendance</button> <button class="button button-secondary" data-act="csv">Export CSV</button></section>` : ""}
  <section class="metrics" id="stats"></section>
  ${isAdmin() ? '<section class="content-section"><h2>Teacher Accounts</h2><div id="teacher-list"></div></section>' : ""}
  <section class="content-section"><h2>Notices</h2>${isStaff() ? '<form id="notice-form" class="portal-form"><label>New notice<input name="text" required maxlength="200"></label><button class="button button-primary">Post</button></form>' : ""}<div id="notices"></div></section>
  <section class="content-section" id="list"></section>`;
  if (isStaff()) {
    $("#search").oninput = (e) => {
      query = e.target.value.toLowerCase();
      render();
    };
    $("#dept").onchange = (e) => {
      dept = e.target.value;
      render();
    };
    $("#low").onchange = (e) => {
      low = e.target.checked;
      render();
    };
    $("#date").onchange = (e) => {
      date = e.target.value || today();
      render();
    };
  }
}

// Calculate the student's attendance percentage from saved attendance days.
function percent(id) {
  const days = Object.values(attendance[id] || {});
  return days.length
    ? Math.round((days.filter((d) => d === "P").length / days.length) * 100) +
        "%"
    : "—";
}

// Calculate the student's average score as a percentage of available marks.
function average(id) {
  const list = Object.values(marks[id] || {}),
    total = list.reduce((t, m) => t + m.total, 0);
  return total
    ? Math.round((list.reduce((t, m) => t + m.score, 0) / total) * 100) + "%"
    : "—";
}

// Filter the current student list by search, department, and attendance.
const isLow = (id) => parseInt(percent(id)) < LOW;
const shown = () =>
  Object.entries(students).filter(
    ([id, s]) =>
      `${s.name} ${s.roll} ${s.department}`.toLowerCase().includes(query) &&
      (!dept || s.department === dept) &&
      (!low || isLow(id)),
  );

// Render dashboard summaries, notices, teacher accounts, and departments.
function renderExtras() {
  const ids = Object.keys(students);
  const cards = isStaff()
    ? [
        ["Students", ids.length],
        [
          "Present on " + date,
          ids.filter((i) => attendance[i]?.[date] === "P").length,
        ],
        [`Below ${LOW}%`, ids.filter(isLow).length],
      ]
    : [
        ["My attendance", percent(me.studentId)],
        ["My average", average(me.studentId)],
      ];
  $("#stats").innerHTML = cards
    .map(
      ([k, v]) =>
        `<article class="metric-card"><div><span>${esc(k)}</span><strong>${esc(v)}</strong></div></article>`,
    )
    .join("");
  $("#notices").innerHTML =
    Object.entries(notices)
      .reverse()
      .map(
        ([k, n]) =>
          `<p><b>${esc(n.date)}</b> · ${esc(n.text)} <small>${esc(n.by)}</small>${isStaff() ? ` <button data-act="unnotice" data-id="${k}">Delete</button>` : ""}</p>`,
      )
      .join("") || "<p>No notices yet.</p>";
  if ($("#teacher-list"))
    $("#teacher-list").innerHTML =
      Object.entries(teachers)
        .map(
          ([uid, t]) =>
            `<div class="teacher-row"><strong>${esc(t.name)}</strong><span>${esc(t.email || "Teacher account")}</span><small>Teacher</small><button class="button button-secondary" data-act="deactivate-teacher" data-id="${uid}">Remove portal access</button></div>`,
        )
        .join("") ||
      "<p>No teacher accounts yet. Use + Teacher to add one.</p>";
  if ($("#dept"))
    $("#dept").innerHTML =
      '<option value="">All</option>' +
      [...new Set(Object.values(students).map((s) => s.department))]
        .sort()
        .map(
          (d) => `<option ${d === dept ? "selected" : ""}>${esc(d)}</option>`,
        )
        .join("");
}

// Download the currently filtered student rows as a spreadsheet-safe CSV.
function exportCsv() {
  const cell = (v) =>
    `"${String(v ?? "")
      .replace(/^[=+\-@]/, "'$&")
      .replace(/"/g, '""')}"`;
  const rows = [
    ["Roll no", "Name", "Department", "Batch", "Attendance", "Average", date],
    ...shown().map(([id, s]) => [
      s.roll,
      s.name,
      s.department,
      s.batch,
      percent(id),
      average(id),
      attendance[id]?.[date] || "",
    ]),
  ];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([rows.map((r) => r.map(cell).join(",")).join("\n")], {
      type: "text/csv",
    }),
  );
  a.download = `students-${date}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

// Refresh the visible dashboard from the latest subscribed Firebase values.
function render() {
  renderExtras();
  const rows = shown();
  $("#list").innerHTML =
    `<table class="attendance-table"><thead><tr><th>Student</th><th>Roll no</th><th>Attendance</th>${isStaff() ? "<th>" + date + "</th>" : ""}<th></th></tr></thead><tbody>${
      rows
        .map(([id, s]) => {
          const mark = attendance[id]?.[date];
          return `<tr><td>${s.photo ? `<img src="${esc(s.photo)}" alt="" width="34" height="34"> ` : ""}${esc(s.name)}<br><small>${esc(s.department)} · ${esc(s.batch)}</small></td><td>${esc(s.roll)}</td><td>${percent(id)}</td>${isStaff() ? `<td>${["P", "A"].map((v) => `<button class="button ${mark === v ? "button-primary" : "button-secondary"}" data-act="mark" data-id="${id}" data-v="${v}">${v}</button>`).join(" ")}</td>` : ""}<td><button class="button button-secondary" data-act="view" data-id="${id}">Record</button>${isStaff() ? ` <button class="button button-secondary" data-act="edit" data-id="${id}">Edit</button>` : ""}</td></tr>`;
        })
        .join("") || '<tr><td colspan="5">No students to show.</td></tr>'
    }</tbody></table>`;
  if (openId && $("#record")) renderRecord();
}

// Open the shared dialog and append its common close control.
function open(html) {
  $("#dialog").innerHTML =
    html +
    '<p><button class="button button-secondary" data-act="close">Close</button></p>';
  if (!$("#dialog").open) $("#dialog").showModal();
}

// Show one student's marks and attendance, with staff-only mark entry.
function openRecord(id) {
  openId = id;
  open(
    `<div id="record"></div>${isStaff() ? `<form id="mark-form" class="portal-form"><div class="form-row"><label>Type<select name="type"><option>Assignment</option><option>Quiz</option><option>Result</option></select></label><label>Title<input name="title" required maxlength="60"></label></div><div class="form-row"><label>Score<input name="score" type="number" min="0" step="0.5" required></label><label>Out of<input name="total" type="number" min="1" required></label></div><button class="button button-primary">Save marks</button></form>` : ""}`,
  );
  renderRecord();
}

// Render the selected student's marks and attendance history.
function renderRecord() {
  const s = students[openId];
  if (!s) return;
  const list = Object.entries(marks[openId] || {});
  const days = Object.entries(attendance[openId] || {})
    .sort()
    .reverse();
  $("#record").innerHTML =
    `<h2>${esc(s.name)}</h2><p>${esc(s.roll)} · ${esc(s.email)} · Attendance ${percent(openId)} · Average ${average(openId)}</p>
  <table class="detail-table"><tr><th>Type</th><th>Title</th><th>Score</th><th></th></tr>${list.map(([k, m]) => `<tr><td>${esc(m.type)}</td><td>${esc(m.title)}</td><td>${esc(m.score)}/${esc(m.total)}</td><td>${isStaff() ? `<button data-act="unmark" data-id="${k}">Delete</button>` : ""}</td></tr>`).join("") || '<tr><td colspan="4">No marks yet.</td></tr>'}</table>
  <details><summary>Attendance history (${days.length})</summary>${days.map(([d, v]) => `<div>${esc(d)}: ${v === "P" ? "Present" : "Absent"}</div>`).join("")}</details>`;
}

// Build the add/edit form for a student or the add form for a teacher.
function openForm(kind, id) {
  openId = null;
  const s = students[id] || {},
    teacher = kind === "teacher";
  const field = (n, label, type = "text", req = "required") =>
    `<label>${label}<input name="${n}" type="${type}" value="${esc(s[n])}" ${req} maxlength="80"></label>`;
  open(`<h2>${teacher ? "Add teacher" : id ? "Edit student" : "Add student"}</h2><form id="person-form" class="portal-form" data-kind="${kind}" data-id="${id || ""}">
  ${field("name", "Full name")}${id ? "" : field("email", "Email", "email")}
  ${teacher ? "" : field("roll", "Roll no") + field("batch", "Batch") + field("department", "Department") + field("phone", "Phone", "tel", "") + '<label>Photo<input name="photo" type="file" accept="image/*"></label>'}
  <button class="button button-primary">Save</button>${id ? ` <button type="button" class="button button-secondary" data-act="delete" data-id="${id}">Delete student</button>` : ""}</form>`);
}

// Crop an uploaded profile image to a small square JPEG for database storage.
async function shrink(file) {
  const img = await createImageBitmap(file),
    c = document.createElement("canvas"),
    side = Math.min(img.width, img.height);
  c.width = c.height = 128;
  c.getContext("2d").drawImage(
    img,
    (img.width - side) / 2,
    (img.height - side) / 2,
    side,
    side,
    0,
    0,
    128,
    128,
  );
  return c.toDataURL("image/jpeg", 0.8);
}

// Create an auth account and portal profile without changing the active user.
async function createLogin(email, profile) {
  const { user } = await createUserWithEmailAndPassword(
    maker,
    email,
    crypto.randomUUID(),
  );
  try {
    // The primary app remains signed in as the current Admin/Teacher, so
    // the database rules evaluate the creator's permissions for this write.
    await set(ref(db, "users/" + user.uid), profile);
    await sendPasswordResetEmail(maker, email);
    return user.uid;
  } finally {
    await signOut(maker);
  }
}

// Save the submitted teacher or student profile and create login details if new.
async function savePerson(f) {
  const { photo, ...data } = Object.fromEntries(new FormData(f));
  const { kind, id } = f.dataset;
  if (kind === "teacher")
    await createLogin(data.email, {
      role: "teacher",
      name: data.name,
      email: data.email,
    });
  else {
    if (photo?.size) data.photo = await shrink(photo);
    if (id) await update(ref(db, "students/" + id), data);
    else {
      const key = push(ref(db, "students")).key;
      const authUid = await createLogin(data.email, {
        role: "student",
        name: data.name,
        studentId: key,
      });
      data.authUid = authUid;
      await set(ref(db, "students/" + key), data);
    }
  }
  $("#dialog").close();
  if (!id) alert("Saved. A password link was emailed to " + data.email);
}

// Remove a student's profile and related academic data from the database.
async function deleteStudent(id) {
  if (!confirm("Delete this student, their attendance and marks?")) return;
  const changes = {
    ["students/" + id]: null,
    ["attendance/" + id]: null,
    ["marks/" + id]: null,
  };
  // Admin can also remove the student's portal profile. Teachers cannot read
  // the private users collection, so their deletion only removes academic data.
  const student = students[id];
  if (student?.authUid) changes["users/" + student.authUid] = null;
  if (isAdmin() && !student?.authUid) {
    const users = (await get(ref(db, "users"))).val() || {};
    for (const [uid, u] of Object.entries(users))
      if (u.studentId === id) changes["users/" + uid] = null;
  }
  await update(ref(db), changes);
  $("#dialog").close();
}

// Handle dashboard actions through delegation because its content is dynamic.
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (!b) return;
  const { act, id, v } = b.dataset;
  if (act === "logout") signOut(auth).then(() => location.reload());
  if (act === "add" && isStaff()) openForm("student");
  if (act === "teacher" && isAdmin()) openForm("teacher");
  if (act === "edit" && isStaff()) openForm("student", id);
  if (act === "view") openRecord(id);
  if (act === "csv") exportCsv();
  if (act === "all") {
    const changes = Object.fromEntries(
      shown()
        .filter(([i]) => !attendance[i]?.[date])
        .map(([i]) => [`attendance/${i}/${date}`, "P"]),
    );
    if (
      Object.keys(changes).length &&
      confirm(
        `Mark ${Object.keys(changes).length} students present on ${date}?`,
      )
    )
      update(ref(db), changes).catch(fail);
  }
  if (act === "unnotice" && confirm("Delete this notice?"))
    remove(ref(db, "notices/" + id)).catch(fail);
  if (act === "close") $("#dialog").close();
  if (act === "mark") set(ref(db, `attendance/${id}/${date}`), v).catch(fail);
  if (act === "unmark" && confirm("Delete this mark?"))
    remove(ref(db, `marks/${openId}/${id}`)).catch(fail);
  if (act === "delete" && isStaff()) deleteStudent(id).catch(fail);
  if (
    act === "deactivate-teacher" &&
    isAdmin() &&
    confirm(
      "Remove this teacher's portal access? Their Firebase Authentication account will remain, but they will no longer have a portal profile.",
    )
  ) {
    remove(ref(db, "users/" + id)).catch(fail);
  }
});

// Handle forms created dynamically inside the dashboard and dialog.
document.addEventListener("submit", (e) => {
  const f = e.target;
  if (f.id === "person-form") {
    e.preventDefault();
    const b = f.querySelector("button");
    b.disabled = true;
    savePerson(f).catch((err) => {
      fail(err);
      b.disabled = false;
    });
  }
  if (f.id === "notice-form") {
    e.preventDefault();
    push(ref(db, "notices"), {
      text: f.elements.text.value,
      by: me.name,
      date: today(),
    })
      .then(() => f.reset())
      .catch(fail);
  }
  if (f.id === "mark-form") {
    e.preventDefault();
    const m = Object.fromEntries(new FormData(f));
    m.score = +m.score;
    m.total = +m.total;
    if (m.score > m.total) return alert("Score cannot be more than the total.");
    push(ref(db, "marks/" + openId), m)
      .then(() => f.reset())
      .catch(fail);
  }
});
