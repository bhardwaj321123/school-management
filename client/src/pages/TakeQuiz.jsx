import { Timer, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { api } from '../api.js';
import FileDrop from '../components/FileDrop.jsx';
import Status from '../components/Status.jsx';
import { useFetch } from '../useFetch.js';

const LETTERS = ['a', 'b', 'c', 'd'];

// Shows the rules first. The clock starts only when the student presses Start.
export default function TakeQuiz() {
  const { quizId } = useParams();
  const { data: quizzes, error } = useMyQuizzes();
  const [attempt, setAttempt] = useState(null);
  const [result, setResult] = useState(null);
  const [startError, setStartError] = useState(null);
  const quiz = quizzes?.find((row) => row.id === Number(quizId));

  async function start() {
    try {
      const data = await api(`/quizzes/${quizId}/start`, { method: 'POST' });
      // Only the seconds left come from the server, so a wrong clock on this device does not matter.
      setAttempt({ ...data, endsAt: performance.now() + data.seconds_left * 1000 });
    } catch (err) {
      setStartError(err.message);
    }
  }

  if (result) return <Result title={attempt.title} result={result} />;
  if (attempt) return <Questions attempt={attempt} onDone={setResult} />;
  if (!quizzes) return <Status error={error} data={null} />;
  if (!quiz || quiz.submitted_at) return <p>You have already taken this quiz. <Link to="/quizzes">Back to quizzes</Link></p>;
  return (
    <section className="stage">
      <h1>{quiz.title}</h1>
      <h2>{quiz.question_count} questions in {quiz.time_limit_minutes} minutes</h2>
      <ul>
        <li>The clock starts when you press the button, and it keeps running if you close the page.</li>
        <li>Every answer is saved as you go. When the time is up, your answers are handed in for you.</li>
        <li>For written questions, write on paper and add photos or a PDF before the time is up.</li>
        <li>Your teacher can see how often you leave this page.</li>
      </ul>
      {startError && <div className="alert alert-danger" role="alert">{startError}</div>}
      <button className="btn btn-warning btn-lg" onClick={start}>{quiz.attempt_id ? 'Continue' : 'Start the clock'}</button>
    </section>
  );
}

function useMyQuizzes() {
  const { data: students, error } = useFetch('/students'); // for a student, only themselves
  const quizzes = useFetch(students?.[0] ? `/students/${students[0].id}/quizzes` : null);
  return { data: quizzes.data, error: error ?? quizzes.error };
}

function Questions({ attempt, onDone }) {
  const { attempt_id: attemptId, questions } = attempt;
  const [answers, setAnswers] = useState(attempt.answers); // { questionId: 'a' }
  const [files, setFiles] = useState(attempt.files);
  const [index, setIndex] = useState(0); // questions.length means the last screen
  const [error, setError] = useState(null);
  const [isSending, setIsSending] = useState(false);
  const secondsLeft = useSecondsLeft(attempt.endsAt);
  const isHandingIn = useRef(false);

  const question = questions[index];
  const choiceQuestions = questions.filter((q) => q.type === 'choice');
  const hasWritten = choiceQuestions.length < questions.length;
  const answered = choiceQuestions.filter((q) => answers[q.id]).length;

  async function choose(letter) {
    const before = answers;
    setAnswers({ ...answers, [question.id]: letter });
    setIndex(index + 1);
    try {
      await api(`/attempts/${attemptId}/answers`, { method: 'PUT', body: { question_id: question.id, choice: letter } });
      setError(null);
    } catch (err) {
      setAnswers(before);
      setIndex(index);
      setError(`This answer was not saved. ${err.message}`);
    }
  }

  async function handIn() {
    if (isHandingIn.current) return;
    isHandingIn.current = true;
    try {
      onDone(await api(`/attempts/${attemptId}/submit`, { method: 'POST' }));
    } catch (err) {
      setError(err.message);
      isHandingIn.current = false;
    }
  }

  async function changeFiles(path, options) {
    setIsSending(true);
    try {
      setFiles(await api(`/attempts/${attemptId}/files${path}`, options));
      setError(null);
    } catch (err) {
      setError(err.message);
    }
    setIsSending(false);
  }

  function addFile(file) {
    const body = new FormData();
    body.append('file', file);
    changeFiles('', { method: 'POST', body });
  }

  // Hand in by itself when the time is up.
  const isTimeUp = secondsLeft === 0;
  useEffect(() => {
    if (isTimeUp) handIn();
  }, [isTimeUp]);

  // The A to D keys work as well as clicking.
  useEffect(() => {
    function onKey(event) {
      const letter = event.key.toLowerCase();
      if (question?.type === 'choice' && LETTERS.includes(letter) && !event.metaKey && !event.ctrlKey && !event.altKey) choose(letter);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    function onLeave() {
      if (document.hidden) api(`/attempts/${attemptId}/left`, { method: 'POST' }).catch(() => {});
    }
    document.addEventListener('visibilitychange', onLeave);
    return () => document.removeEventListener('visibilitychange', onLeave);
  }, [attemptId]);

  return (
    <section className={`stage ${secondsLeft <= 60 ? 'hurry' : ''}`}>
      <div className="stage-head">
        <h1>{attempt.title}</h1>
        <strong className="clock" role="timer"><Timer aria-hidden /> {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}</strong>
      </div>
      <div className="time-bar" aria-hidden><i style={{ width: `${(secondsLeft / attempt.total_seconds) * 100}%` }} /></div>
      <div className="steps">
        {questions.map((q, i) => (
          <button key={q.id} className={answers[q.id] || (q.type === 'written' && files.length > 0) ? 'answered' : ''} aria-current={i === index} aria-label={`Question ${i + 1}`} onClick={() => setIndex(i)}>{i + 1}</button>
        ))}
        <button className="finish" aria-current={!question} onClick={() => setIndex(questions.length)}>Hand in</button>
        <span>{answered} of {choiceQuestions.length} answered</span>
      </div>
      {error && <div className="alert alert-danger" role="alert">{error}</div>}

      <AnimatePresence mode="wait">
        <motion.div key={index} initial={{ x: 60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -60, opacity: 0 }} transition={{ duration: 0.16 }}>
          {question && <h2>{question.text} <small>{question.max_marks} {question.max_marks === 1 ? 'mark' : 'marks'}</small></h2>}
          {question?.type === 'choice' && (
            <div className="options">
              {LETTERS.map((letter) => (
                <button key={letter} aria-pressed={answers[question.id] === letter} onClick={() => choose(letter)}>
                  <b>{letter.toUpperCase()}</b>{question[`option_${letter}`]}
                </button>
              ))}
            </div>
          )}
          {question?.type === 'written' && (
            <>
              <p>Write your answer on paper with the question’s first words above it. Then add a photo or PDF.</p>
              <AnswerFiles files={files} isSending={isSending} onAdd={addFile} onRemove={(id) => changeFiles(`/${id}`, { method: 'DELETE' })} />
              <button className="btn btn-light" onClick={() => setIndex(index + 1)}>Next</button>
            </>
          )}
          {!question && (
            <>
              <h2>{answered === choiceQuestions.length ? 'Ready to hand in' : `${choiceQuestions.length - answered} not answered yet`}</h2>
              {hasWritten && <AnswerFiles files={files} isSending={isSending} onAdd={addFile} onRemove={(id) => changeFiles(`/${id}`, { method: 'DELETE' })} />}
              <p>You can hand in once. To change an answer, press its number above.</p>
              <button className="btn btn-warning btn-lg" onClick={handIn} disabled={isSending}>Hand in quiz</button>
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </section>
  );
}

function AnswerFiles({ files, isSending, onAdd, onRemove }) {
  return (
    <div className="answer-files">
      <FileDrop accept=".pdf,.jpg,.jpeg,.png" onFile={onAdd} isBusy={isSending} busyText="Sending your file.">
        Drop a photo or PDF of your written answers, or click to choose one
      </FileDrop>
      <ul>
        {files.map((file) => (
          <li key={file.id}>{file.file_name} <button aria-label={`Remove ${file.file_name}`} disabled={isSending} onClick={() => onRemove(file.id)}><X size={18} /></button></li>
        ))}
      </ul>
    </div>
  );
}

function useSecondsLeft(endsAt) {
  const read = () => Math.max(0, Math.ceil((endsAt - performance.now()) / 1000));
  const [seconds, setSeconds] = useState(read);
  useEffect(() => {
    const timer = setInterval(() => setSeconds(read()), 250);
    return () => clearInterval(timer);
  }, [endsAt]);
  return seconds;
}

function Result({ title, result }) {
  return (
    <section className="stage">
      <h1>{title}</h1>
      <h2>{result.total > 0 ? `You scored ${result.score} out of ${result.total}` : 'Your answers are handed in'}</h2>
      {result.total <= 10 && (
        <div className="stars" aria-hidden>
          {Array.from({ length: result.total }, (_, i) => (
            <motion.svg key={i} viewBox="0 0 24 24" initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', bounce: 0.55, delay: 0.2 + i * 0.18 }}>
              <path className={i < result.score ? 'won' : ''} d="M12 2l3 6.6 7.2.8-5.4 4.8 1.6 7L12 17.6 5.6 21.2l1.6-7L1.8 9.4 9 8.6z" />
            </motion.svg>
          ))}
        </div>
      )}
      {result.waits_for_teacher && <p>Your teacher will mark the written answers. Those marks are added later.</p>}
      <Link className="btn btn-warning btn-lg" to="/leaderboard">See the race</Link>
    </section>
  );
}
