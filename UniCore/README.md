# 🎓 UniCore — Firebase Student Portal

### One Portal. Three Roles. One Academic Workspace.

A responsive, Firebase-powered student management portal built with **HTML, CSS, JavaScript, and Firebase Realtime Database**.

The project brings Admins, Teachers, and Students into one application. Each user selects their account type on the login screen and lands in a workspace with tools suited to their role.

> **Project focus:** a practical, fully usable academic portal for an ICT final-week project — functional first, beautiful second, complicated never.

---

## ✨ Features

### 🔐 One Login — Three Roles
- Select **Admin**, **Teacher**, or **Student** on the login screen.
- Sign in using an email/username and password.
- The selected role must match the role stored in Firebase.
- Password setup/reset through Firebase Authentication.

### 🛡️ Admin Workspace
- Add teachers and students.
- View teacher accounts.
- Remove a teacher's portal profile/access.
- View, search, and filter student records.
- Edit and delete student records.
- Mark attendance and enter marks.
- Publish and delete notices.
- View basic attendance statistics.
- Export the student list as CSV.

### 👩‍🏫 Teacher Workspace
- Add, view, edit, and delete student records.
- Mark daily attendance.
- Mark all currently unmarked students present.
- Enter and remove marks.
- View student attendance and academic averages.
- Publish and delete notices.
- Search and filter student records.
- Export student data as CSV.

### 🎓 Student Workspace
- View their own student profile.
- Check personal attendance percentage and history.
- View marks and academic average.
- Read portal notices.

### 🎨 Interface
- Dark, modern dashboard styling.
- Responsive layout for desktop and mobile.
- Search, department filters, and attendance-date selection.
- Student record dialog with attendance and marks history.

---

## 🧰 Tech Stack

| Technology | Usage |
|---|---|
| HTML5 | Application structure |
| CSS3 | Styling and responsive UI |
| JavaScript (ES Modules) | Application logic |
| Firebase Authentication | Sign-in and password reset |
| Firebase Realtime Database | User profiles and academic data |

---

## 📁 Project Structure

```text
Student-Portal-Firebase/
├── index.html
├── styles.css
├── app.js
├── firebase-config.js
├── database.rules.json
├── admin-profile.json
└── README.md
```

---

## 🚀 Run the Project

### 1. Download or clone

```bash
git clone https://github.com/YOUR-USERNAME/Student-Portal-Firebase.git
cd Student-Portal-Firebase
```

### 2. Configure Firebase

Create a project at [Firebase Console](https://console.firebase.google.com/).

Enable:
- **Authentication → Sign-in method → Email/Password**
- **Realtime Database**

Copy your Firebase Web App configuration into `firebase-config.js`.

### 3. Create the first Admin

1. Open **Firebase Authentication → Users**.
2. Add an admin account using an email address and a password.
3. Copy the new user's UID.
4. In **Realtime Database → Data**, create:

```json
{
  "users": {
    "YOUR_ADMIN_UID": {
      "role": "admin",
      "name": "Administrator",
      "email": "admin@example.com"
    }
  }
}
```

Replace `YOUR_ADMIN_UID` and the example email with your actual values. Do not upload real passwords or private student data to GitHub.

### 4. Publish the database rules

Open **Realtime Database → Rules**, paste the contents of `database.rules.json`, review them, and publish.

The rules support the project's three roles:
- Admins manage teachers and students.
- Teachers manage student academic records.
- Students can read their own academic records.

These rules are intentionally designed for this project scope; review and strengthen them before using real institutional or sensitive data.

### 5. Run locally

Because the app uses JavaScript modules, serve it through a local web server instead of opening `index.html` directly.

For example:

```bash
python -m http.server 8000
```

Then visit:

```text
http://localhost:8000
```

You can also use the **Live Server** extension in Visual Studio Code.

### 6. Deploy (optional)

You can host the static project using Firebase Hosting, GitHub Pages, or Netlify. Add the deployed domain to **Firebase Authentication → Settings → Authorized domains**.

---

## 🧭 How Account Creation Works

- The first Admin account is created manually in Firebase.
- Admins can create Teacher accounts.
- Admins and Teachers can create Student accounts.
- When a Teacher or Student account is created, the portal sends a Firebase password-reset/setup email.
- The new user chooses their password through that email before signing in.

**Important:** The login role selector is not a way to grant permissions. Firebase profile data determines the user's actual role.

---

## 🗺️ Possible Future Improvements

- [ ] Dedicated class and subject management.
- [ ] Assignment upload and submission.
- [ ] Printable student report cards.
- [ ] Better teacher account deactivation workflow.
- [ ] More dashboard charts and summaries.
- [ ] Profile picture upload using Firebase Storage.

---

## ⚠️ Project Notes

- This is an educational project, not a production-ready school information system.
- The Firebase Web App config is intended for client-side use; database security rules are still essential.
- Never commit service-account keys, passwords, or real student exports.
- Removing a teacher's portal profile blocks access to the portal, but does **not** delete that user from Firebase Authentication.
- Teacher access currently covers the student records in this project; class-wise restrictions are not implemented.

---

## 🎯 Project Vision

UniCore demonstrates how a simple web application can bring everyday academic tasks into one organized place.

**Three roles. One platform. A simpler way to manage student life.**

---

⭐ If you find this project useful, consider giving the repository a star.

*Developed as an educational ICT project.*
