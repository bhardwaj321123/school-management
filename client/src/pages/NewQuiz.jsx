import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { api } from '../api.js';

const LETTERS = ['a', 'b', 'c', 'd'];

let nextKey = 1;
const emptyQuestion = (type) => ({
  key: nextKey++, // only for React, so removing a question keeps the others in place
  type,
  text: '',
  max_marks: type === 'choice' ? 1 : 5,
  option_a: '',
  option_b: '',
  option_c: '',
  option_d: '',
  correct_option: '',
});

export default function NewQuiz() {
  const { classId } = useParams();
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [minutes, setMinutes] = useState(10);
  const [questions, setQuestions] = useState([emptyQuestion('choice')]);
  const [error, setError] = useState(null);
  const totalMarks = questions.reduce((sum, question) => sum + Number(question.max_marks), 0);

  function update(key, field, value) {
    setQuestions(questions.map((q) => (q.key === key ? { ...q, [field]: value } : q)));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    try {
      await api(`/classes/${classId}/quizzes`, { method: 'POST', body: { title, time_limit_minutes: minutes, questions } });
      navigate('/quizzes');
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <h1>New quiz</h1>
      <div className="row">
        <label className="col-md-8 mb-3">Title<input className="form-control" required maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label className="col-md-4 mb-3">Time limit in minutes<input className="form-control" type="number" required min="1" max="180" value={minutes} onChange={(e) => setMinutes(e.target.value)} /></label>
      </div>

      {questions.map((question, index) => (
        <fieldset className="panel" key={question.key}>
          <div className="panel-head">
            <legend>Question {index + 1}{question.type === 'written' && ', written answer'}</legend>
            <label className="marks-input">Marks<input className="form-control" type="number" required min="1" max="100" value={question.max_marks} onChange={(e) => update(question.key, 'max_marks', e.target.value)} /></label>
          </div>
          <textarea className="form-control mb-3" rows={2} aria-label={`Question ${index + 1} text`} placeholder="Question" required maxLength={500} value={question.text} onChange={(e) => update(question.key, 'text', e.target.value)} />
          {question.type === 'written' && <p>Students write on paper and hand in photos or a PDF. You give the marks.</p>}
          {question.type === 'choice' && (
            <>
              <p>Fill in four options and select the correct one.</p>
              {LETTERS.map((letter) => (
                <div className="input-group mb-2" key={letter}>
                  <span className="input-group-text">
                    <input className="form-check-input mt-0" type="radio" name={`correct-${question.key}`} aria-label={`Option ${letter.toUpperCase()} is correct`} required checked={question.correct_option === letter} onChange={() => update(question.key, 'correct_option', letter)} />
                  </span>
                  <input className="form-control" aria-label={`Option ${letter.toUpperCase()}`} placeholder={`Option ${letter.toUpperCase()}`} required maxLength={200} value={question[`option_${letter}`]} onChange={(e) => update(question.key, `option_${letter}`, e.target.value)} />
                </div>
              ))}
            </>
          )}
          {questions.length > 1 && <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => setQuestions(questions.filter((q) => q.key !== question.key))}>Remove question</button>}
        </fieldset>
      ))}

      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      <div className="toolbar">
        <button type="button" className="btn btn-outline-dark" onClick={() => setQuestions([...questions, emptyQuestion('choice')])}>Add choice question</button>
        <button type="button" className="btn btn-outline-dark" onClick={() => setQuestions([...questions, emptyQuestion('written')])}>Add written question</button>
        <button className="btn btn-primary">Create quiz, {totalMarks} marks</button>
      </div>
    </form>
  );
}
