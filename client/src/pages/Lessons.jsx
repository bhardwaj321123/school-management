import { FileText, SquarePlay } from 'lucide-react';
import { useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import ConfirmButton from '../components/ConfirmButton.jsx';
import FileDrop from '../components/FileDrop.jsx';
import { ClassPicker } from '../components/Picker.jsx';
import Status from '../components/Status.jsx';
import { formatDate, groupBy } from '../format.js';
import { canEdit } from '../roles.js';
import { useFetch } from '../useFetch.js';
import { serverUrl } from '../school.js';

const FILE_TYPES = '.pdf,.doc,.docx,.txt,.ppt,.pptx,.jpg,.jpeg,.png,.mp4,.mp3';

export default function Lessons() {
  const { user } = useAuth();
  return (
    <>
      <h1>Lessons</h1>
      <ClassPicker>{(schoolClass) => <ClassLessons classId={schoolClass.id} mayEdit={canEdit(user)} />}</ClassPicker>
    </>
  );
}

function ClassLessons({ classId, mayEdit }) {
  const { data, error, reload } = useFetch(`/classes/${classId}/materials`);
  const [isAdding, setIsAdding] = useState(false);

  async function remove(id) {
    await api(`/materials/${id}`, { method: 'DELETE' });
    reload();
  }

  return (
    <>
      {mayEdit && !isAdding && <p><button className="btn btn-primary" onClick={() => setIsAdding(true)}>Add lecture or notes</button></p>}
      {isAdding && <NewLesson classId={classId} onDone={() => { setIsAdding(false); reload(); }} onCancel={() => setIsAdding(false)} />}
      <Status error={error} data={data} empty="There are no lectures or notes yet." />
      {Object.entries(groupBy(data ?? [], 'subject')).map(([subject, lessons]) => (
        <section key={subject} className="lessons">
          <h2>{subject}</h2>
          <ul>
            {lessons.map((lesson) => (
              <li key={lesson.id} className={lesson.type}>
                {lesson.type === 'lecture' ? <SquarePlay size={34} aria-hidden /> : <FileText size={34} aria-hidden />}
                <strong>{lesson.title}</strong>
                <small>{lesson.type === 'lecture' ? 'Lecture' : 'Notes'} by {lesson.teacher_name}, {formatDate(lesson.created_at)}</small>
                <span className="toolbar">
                  {lesson.file_name && <a className="btn btn-dark btn-sm" href={serverUrl(`/materials/${lesson.id}/file`)} target="_blank" rel="noreferrer">Open file</a>}
                  {lesson.link && <a className="btn btn-dark btn-sm" href={lesson.link} target="_blank" rel="noreferrer">Open link</a>}
                  {lesson.can_edit && <ConfirmButton onConfirm={() => remove(lesson.id)}>Delete</ConfirmButton>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

function NewLesson({ classId, onDone, onCancel }) {
  const [file, setFile] = useState(null);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    const body = new FormData(event.currentTarget);
    if (file) body.append('file', file); // last, so the server has read the other fields
    setIsBusy(true);
    try {
      await api(`/classes/${classId}/materials`, { method: 'POST', body });
      onDone();
    } catch (err) {
      setError(err.message);
      setIsBusy(false);
    }
  }

  return (
    <form className="panel" onSubmit={handleSubmit}>
      <h2>Add lecture or notes</h2>
      <div className="row">
        <label className="col-md-3 mb-3">Type<select className="form-select" name="type"><option value="notes">Notes</option><option value="lecture">Lecture</option></select></label>
        <label className="col-md-3 mb-3">Subject<input className="form-control" name="subject" required maxLength={50} /></label>
        <label className="col-md-6 mb-3">Title<input className="form-control" name="title" required maxLength={150} /></label>
        <label className="col-12 mb-3">Link, for example to a video<input className="form-control" type="url" name="link" placeholder="https://" maxLength={500} /></label>
      </div>
      <FileDrop accept={FILE_TYPES} onFile={setFile} isBusy={isBusy} busyText="Sending the file. A video can take a while.">
        {file ? file.name : 'Drop a PDF, document, slides or video here, or click to choose. Up to 200 MB.'}
      </FileDrop>
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      <div className="toolbar">
        <button className="btn btn-primary" disabled={isBusy}>Add for the class</button>
        <button type="button" className="btn btn-outline-dark" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
