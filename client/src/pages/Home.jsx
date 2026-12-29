import { useAuth } from '../AuthContext.jsx';
import { StudentPicker } from '../components/Picker.jsx';
import { isStaff } from '../roles.js';
import StaffHome from './StaffHome.jsx';
import StudentHome from './StudentHome.jsx';

export default function Home() {
  const { user } = useAuth();
  return isStaff(user) ? <StaffHome /> : <FamilyHome />;
}

function FamilyHome() {
  return <StudentPicker>{(student) => <StudentHome student={student} />}</StudentPicker>;
}
