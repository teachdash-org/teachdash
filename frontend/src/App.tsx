import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Route, Routes, useLocation } from 'react-router'
import { AuthProvider } from './auth/AuthProvider'
import {
  AnonymousOnly,
  HomeRedirect,
  RequireRole,
  RequireUser,
  withStartupFocus,
} from './auth/guards'
import { AppFrame } from './ui/AppFrame'
import { PublicFrame } from './ui/PublicFrame'
import { AdminTeacherPage } from './pages/AdminTeacherPage'
import { AdminTeachersPage } from './pages/AdminTeachersPage'
import { CabinetPage } from './pages/CabinetPage'
import { CoursePage } from './pages/CoursePage'
import { CoursesPage } from './pages/CoursesPage'
import { ForgotPasswordPage } from './pages/ForgotPasswordPage'
import { ImportPage } from './pages/ImportPage'
import { ImportsPage } from './pages/ImportsPage'
import { JoinPage } from './pages/JoinPage'
import { LessonPage } from './pages/LessonPage'
import { LessonPreviewPage } from './pages/LessonPreviewPage'
import { LiveTeacherPage } from './pages/LiveTeacherPage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { PracticePage } from './pages/PracticePage'
import { ProfilePage } from './pages/ProfilePage'
import { SetPasswordPage } from './pages/SetPasswordPage'
import { StudentCoursePage } from './pages/StudentCoursePage'
import { StudentHomeworkPage } from './pages/StudentHomeworkPage'
import { StudentHomeworkDoPage } from './pages/StudentHomeworkDoPage'
import { StudentLessonPage } from './pages/StudentLessonPage'
import { StudentLessonsPage } from './pages/StudentLessonsPage'
import { StudentLiveBanner } from './pages/StudentLiveBanner'
import { StudentLivePage } from './pages/StudentLivePage'
import { StudentResultsPage } from './pages/StudentResultsPage'
import { StudentsPage } from './pages/StudentsPage'
import { StudentTeachersPage } from './pages/StudentTeachersPage'
import { TeacherHomeworkPage } from './pages/TeacherHomeworkPage'
import { TeacherHomeworkReviewPage } from './pages/TeacherHomeworkReviewPage'
import { TeacherVocabularyPage } from './pages/TeacherVocabularyPage'
import { VerifyEmailPage } from './pages/VerifyEmailPage'
import { VocabularyPage } from './pages/VocabularyPage'

export function App() {
  const { t } = useTranslation()

  useEffect(() => {
    document.title = t('app.name')
  }, [t])

  // Whether the app has navigated since it loaded, so that a page can tell an in-app
  // entry, Back included, from a first load or a reload. Set while rendering: a page's
  // effects run before the App's.
  const { key } = useLocation()
  const [firstKey] = useState(key)
  const [navigated, setNavigated] = useState(false)
  if (!navigated && key !== firstKey) {
    setNavigated(true)
  }

  // The sign-in whose navigation shows "Dictionary" (web-client R36). Above the routes, so
  // that a visit to a public page keeps it.
  const dictionaryEntry = useState<string>()

  return (
    <AuthProvider>
      <Routes>
        <Route path="/" element={<HomeRedirect />} />
        <Route element={<PublicFrame />}>
          <Route
            path="/login"
            element={
              <AnonymousOnly>
                <LoginPage focusOnArrival={navigated} />
              </AnonymousOnly>
            }
          />
          <Route
            path="/forgot-password"
            element={
              <AnonymousOnly>
                <ForgotPasswordPage focusOnArrival={navigated} />
              </AnonymousOnly>
            }
          />
          <Route path="/set-password" element={<SetPasswordPage />} />
          <Route path="/join" element={<JoinPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
        </Route>
        <Route
          element={
            <AppFrame
              banner={<StudentLiveBanner />}
              dictionaryEntry={dictionaryEntry}
            />
          }
        >
          <Route
            path="/admin"
            element={
              <RequireRole role="ADMIN">
                <AdminTeachersPage />
              </RequireRole>
            }
          />
          <Route
            path="/admin/teachers/:teacherId"
            element={
              <RequireRole role="ADMIN">
                <AdminTeacherPage />
              </RequireRole>
            }
          />
          <Route
            path="/teacher"
            element={
              <RequireRole role="TEACHER">
                <CoursesPage />
              </RequireRole>
            }
          />
          <Route
            path="/teacher/courses/:courseId"
            element={
              <RequireRole role="TEACHER">
                <CoursePage />
              </RequireRole>
            }
          />
          <Route
            path="/teacher/courses/:courseId/lessons/:lessonId"
            element={
              <RequireRole role="TEACHER">
                <LessonPage />
              </RequireRole>
            }
          />
          <Route
            path="/teacher/courses/:courseId/lessons/:lessonId/preview"
            element={
              <RequireRole role="TEACHER">
                <LessonPreviewPage />
              </RequireRole>
            }
          />
          <Route
            path="/teacher/courses/:courseId/students/:studentId"
            element={
              <RequireRole role="TEACHER">
                <StudentLessonsPage />
              </RequireRole>
            }
          />
          <Route
            path="/teacher/courses/:courseId/students/:studentId/lessons/:lessonId"
            element={
              <RequireRole role="TEACHER">
                <StudentResultsPage />
              </RequireRole>
            }
          />
          <Route
            path="/teacher/courses/:courseId/students/:studentId/homework"
            element={
              <RequireRole role="TEACHER">
                <TeacherHomeworkPage />
              </RequireRole>
            }
          />
          <Route
            path="/teacher/courses/:courseId/students/:studentId/homework/:homeworkId"
            element={
              <RequireRole role="TEACHER">
                <TeacherHomeworkReviewPage />
              </RequireRole>
            }
          />
          <Route
            path="/teacher/live/:sessionId"
            element={
              <RequireRole role="TEACHER">
                <LiveTeacherPage />
              </RequireRole>
            }
          />
          <Route
            path="/teacher/imports"
            element={
              <RequireRole role="TEACHER">
                <ImportsPage />
              </RequireRole>
            }
          />
          <Route
            path="/teacher/imports/:importId"
            element={
              <RequireRole role="TEACHER">
                <ImportPage />
              </RequireRole>
            }
          />
          <Route
            path="/teacher/students"
            element={
              <RequireRole role="TEACHER">
                <StudentsPage />
              </RequireRole>
            }
          />
          <Route
            path="/teacher/students/:studentId/vocabulary"
            element={
              <RequireRole role="TEACHER">
                <TeacherVocabularyPage />
              </RequireRole>
            }
          />
          <Route
            path="/student"
            element={
              <RequireRole role="STUDENT">
                <CabinetPage role="STUDENT" />
              </RequireRole>
            }
          />
          <Route
            path="/student/courses/:courseId"
            element={
              <RequireRole role="STUDENT">
                <StudentCoursePage />
              </RequireRole>
            }
          />
          <Route
            path="/student/courses/:courseId/lessons/:lessonId"
            element={
              <RequireRole role="STUDENT">
                <StudentLessonPage />
              </RequireRole>
            }
          />
          <Route
            path="/student/live"
            element={
              <RequireRole role="STUDENT">
                <StudentLivePage />
              </RequireRole>
            }
          />
          <Route
            path="/student/homework"
            element={
              <RequireRole role="STUDENT">
                <StudentHomeworkPage />
              </RequireRole>
            }
          />
          <Route
            path="/student/homework/:homeworkId"
            element={
              <RequireRole role="STUDENT">
                <StudentHomeworkDoPage />
              </RequireRole>
            }
          />
          <Route
            path="/student/teachers"
            element={
              <RequireRole role="STUDENT">
                <StudentTeachersPage />
              </RequireRole>
            }
          />
          <Route
            path="/student/vocabulary"
            element={
              <RequireRole role="STUDENT">
                <VocabularyPage />
              </RequireRole>
            }
          />
          <Route
            path="/student/vocabulary/practice"
            element={
              <RequireRole role="STUDENT">
                <PracticePage />
              </RequireRole>
            }
          />
          <Route
            path="/profile"
            element={
              <RequireUser>
                <ProfilePage />
              </RequireUser>
            }
          />
          <Route path="*" element={withStartupFocus(<NotFoundPage />)} />
        </Route>
      </Routes>
    </AuthProvider>
  )
}
