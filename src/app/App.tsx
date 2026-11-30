import { useEffect, useState, type ReactNode } from 'react';
import { Shell, ToastProvider, initialsOf, useHashRoute, type NavItem } from '@demo/shell';
import { avatarColor } from '../config.ts';
import { ModelProvider, useModel } from './model.tsx';
import { readSession, writeSession, type Session } from './session.ts';
import { Login } from './pages/Login.tsx';
import { Today } from './pages/Today.tsx';
import { Fees } from './pages/Fees.tsx';
import { Students } from './pages/Students.tsx';
import { Admissions } from './pages/Admissions.tsx';
import { Classes } from './pages/Classes.tsx';
import { AttendancePage } from './pages/Attendance.tsx';
import { Exams } from './pages/Exams.tsx';
import { Reports } from './pages/Reports.tsx';
import { Messages } from './pages/Messages.tsx';
import { SettingsPage } from './pages/Settings.tsx';
import { TeacherHome, Earnings, LessonsAdmin } from './pages/Teacher.tsx';
import { Portal } from './pages/Portal.tsx';
import { PayPage } from './pages/Pay.tsx';
import { ReceiptPage } from './pages/Receipt.tsx';
import { DemoBar } from './parts/DemoBar.tsx';
import { StudentDrawer } from './parts/StudentDrawer.tsx';
import { Brand } from './parts/Brand.tsx';
import { ViewBar } from './parts/ViewBar.tsx';

export function App() {
  return (
    <ToastProvider>
      <ModelProvider fallback={<div className="boot"><Brand /></div>}>
        <Router />
      </ModelProvider>
    </ToastProvider>
  );
}

function Router() {
  const [route, go] = useHashRoute('/');
  const [session, setSession] = useState<Session | null>(readSession);
  const login = (s: Session | null) => { writeSession(s); setSession(s); go(s ? home(s) : '/'); };

  // public pages work without signing in (links from WhatsApp messages)
  const staff = session && (session.role === 'owner' || session.role === 'teacher');
  const backTo = () => go(session ? home(session) : '/');
  if (route[0] === 'pay' || route[0] === 'receipt') {
    return (
      <div className="vw">
        <ViewBar icon={route[0] === 'pay' ? 'fees' : 'file'} title={route[0] === 'pay' ? 'Pay-by-link page' : 'Receipt'}
          hint={route[0] === 'pay'
            ? 'What a parent opens from a WhatsApp fee reminder. Enter an index number such as PL-0002, pick a method and pay.'
            : 'The receipt link sent on WhatsApp after a payment. It can be printed or saved as PDF.'}
          back={staff ? 'Back to dashboard' : session ? 'Back to the portal' : 'Back to sign-in'} onBack={backTo} />
        {route[0] === 'pay' ? <PayPage indexNo={route[1] ?? ''} /> : <ReceiptPage paymentId={route[1] ?? ''} />}
      </div>
    );
  }

  if (!session) return <Login onPick={login} />;
  if (session.role === 'student' || session.role === 'parent') {
    return (
      <div className="vw">
        <ViewBar icon="students" title={session.role === 'parent' ? 'Parent portal' : 'Student portal'}
          hint={session.role === 'parent'
            ? 'What a parent sees on their phone: fees for each month, attendance and results. Try Pay now.'
            : 'What a student sees on their phone. Unpaid months lock that month’s lessons: pay to open them, then try Lessons and My card.'}
          back="Back to sign-in" onBack={() => login(null)} />
        <Portal session={session} tab={route[1] ?? 'fees'} onLogout={() => login(null)} />
      </div>
    );
  }
  return <Staff session={session as StaffSession} route={route} go={go} onLogout={() => login(null)} />;
}

type StaffSession = Extract<Session, { role: 'owner' } | { role: 'teacher' }>;

const home = (s: Session) => (s.role === 'owner' ? '/today' : s.role === 'teacher' ? '/teach' : '/me');

function Staff({ session, route, go, onLogout }: {
  session: StaffSession; route: string[]; go: (p: string) => void; onLogout: () => void;
}) {
  const m = useModel();
  const [openStudent, setOpenStudent] = useState<string | null>(null);
  const page = route[0] ?? (session.role === 'owner' ? 'today' : 'teach');

  useEffect(() => { if (!route[0]) go(home(session)); }, [route, go, session]);

  const overdueStudents = new Set([...m.bal.values()].filter(b => b.balance > 0 && b.status !== 'due').map(b => b.fee.studentId)).size;
  const newApps = m.doc.applications.filter(a => a.status === 'new').length;

  const nav: NavItem[] = session.role === 'owner'
    ? [
      { id: 'today', label: 'Today', icon: 'today' },
      { id: 'fees', label: 'Fees', icon: 'fees', badge: overdueStudents },
      { id: 'students', label: 'Students', icon: 'students' },
      { id: 'admissions', label: 'Admissions', icon: 'admissions', badge: newApps },
      { id: 'classes', label: 'Classes', icon: 'classes' },
      { id: 'attendance', label: 'Attendance', icon: 'attendance' },
      { id: 'exams', label: 'Exams', icon: 'exams' },
      { id: 'reports', label: 'Reports', icon: 'reports' },
      { id: 'messages', label: 'Messages', icon: 'messages' },
      { id: 'settings', label: 'Settings', icon: 'settings' },
    ]
    : [
      { id: 'teach', label: 'My classes', icon: 'today' },
      { id: 'attendance', label: 'Attendance', icon: 'attendance' },
      { id: 'lessons', label: 'Lessons', icon: 'book' },
      { id: 'exams', label: 'Marks', icon: 'exams' },
      { id: 'earnings', label: 'Earnings', icon: 'reports' },
    ];

  const teacherId = session.role === 'teacher' ? session.teacherId : undefined;
  const open = (id: string) => setOpenStudent(id);

  let body: ReactNode;
  switch (page) {
    case 'today': body = <Today go={go} openStudent={open} />; break;
    case 'fees': body = <Fees openStudent={open} />; break;
    case 'students': body = <Students openStudent={open} />; break;
    case 'admissions': body = <Admissions openStudent={open} />; break;
    case 'classes': body = <Classes classId={route[1]} go={go} openStudent={open} />; break;
    case 'attendance': body = <AttendancePage sessionId={route[1]} go={go} teacherId={teacherId} />; break;
    case 'exams': body = <Exams examId={route[1]} go={go} teacherId={teacherId} />; break;
    case 'reports': body = <Reports />; break;
    case 'messages': body = <Messages />; break;
    case 'settings': body = <SettingsPage />; break;
    case 'teach': body = teacherId ? <TeacherHome teacherId={teacherId} go={go} /> : <Today go={go} openStudent={open} />; break;
    case 'lessons': body = teacherId ? <LessonsAdmin teacherId={teacherId} /> : <Today go={go} openStudent={open} />; break;
    case 'earnings': body = teacherId ? <Earnings teacherId={teacherId} /> : <Today go={go} openStudent={open} />; break;
    default: body = <Today go={go} openStudent={open} />;
  }

  return (
    <Shell
      brand={<Brand />}
      nav={nav}
      active={page}
      onNavigate={id => go(`/${id}`)}
      user={{
        name: session.name,
        role: session.role === 'owner' ? 'Owner · demo' : 'Teacher · demo',
        initials: initialsOf(session.name),
        color: avatarColor(session.name),
      }}
      onLogout={onLogout}
      banner={<DemoBar />}
    >
      {body}
      {openStudent && session.role === 'owner' && <StudentDrawer studentId={openStudent} onClose={() => setOpenStudent(null)} />}
    </Shell>
  );
}
