import { Printer } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { useAuth } from '../AuthContext.jsx';
import Crest from '../components/Crest.jsx';
import FeeSheet, { METHODS } from '../components/FeeSheet.jsx';
import Status from '../components/Status.jsx';
import { formatDate, formatMoney } from '../format.js';
import { isLeader } from '../roles.js';
import { SCHOOL } from '../school.js';
import { useSchool } from '../SchoolContext.jsx';
import { useFetch } from '../useFetch.js';

function useStudent() {
  const { studentId } = useParams();
  const { data, error } = useFetch('/students');
  return { student: data?.find((row) => row.id === Number(studentId)), isLoaded: Boolean(data), error };
}

// For the office: /fees/:studentId
export function StudentFees() {
  const { student, isLoaded, error } = useStudent();
  if (!student) return <Status error={error} data={isLoaded ? [] : null} empty="This student was not found." />;
  return (
    <>
      <Link to="/fees">All fees</Link>
      <h1>{student.name}, {student.class_name}</h1>
      <FeeSheet student={student} />
    </>
  );
}

// /fees/:studentId/receipts/:paymentId
export function FeeReceipt() {
  const { paymentId } = useParams();
  const { user } = useAuth();
  const { school } = useSchool();
  const { student, isLoaded, error } = useStudent();
  const { data: dues } = useFetch(student ? `/students/${student.id}/fees` : null);
  const due = dues?.find((row) => row.payments.some((payment) => payment.id === Number(paymentId)));
  if (!student || !due) return <Status error={error} data={isLoaded && (!student || dues) ? [] : null} empty="This receipt was not found." />;
  const payment = due.payments.find((row) => row.id === Number(paymentId));

  return (
    <article className="report receipt">
      <Link className="btn btn-outline-dark" to={isLeader(user) ? `/fees/${student.id}` : '/fees'}>Back to the fees</Link>
      <header>
        <Crest school={school} code={SCHOOL} size={64} />
        <div><h1>{school.name}</h1><p>{[school.address, school.phone].filter(Boolean).join(', ')}</p></div>
        <button className="btn btn-outline-dark" onClick={() => window.print()}><Printer size={18} aria-hidden /> Print or save as PDF</button>
      </header>
      <h2>Receipt {String(payment.id).padStart(5, '0')}</h2>
      <dl>
        <dt>Received from</dt><dd>{student.name}, {student.class_name}</dd>
        <dt>For</dt><dd>{due.title}</dd>
        <dt>Date</dt><dd>{formatDate(payment.paid_on)}</dd>
        <dt>Paid by</dt><dd>{METHODS[payment.method]}{payment.note && `, ${payment.note}`}</dd>
        <dt>Amount</dt><dd><strong>{formatMoney(payment.amount)}</strong></dd>
        <dt>Still owed for this fee</dt><dd>{formatMoney(due.owed)}</dd>
      </dl>
    </article>
  );
}
