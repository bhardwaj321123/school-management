// Throw this anywhere in a route to send an error response with that status.
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const FROM_EXPRESS = { 404: 'This file is not on the server any more.', 413: 'That is too much text for one request.' };

// The last middleware in app.js. Express sends every thrown error here.
export function handleErrors(error, req, res, next) {
  if (res.headersSent) return next(error); // part of the answer is already on its way, so Express ends it
  // A route may have announced a file before it failed. The answer is text now.
  res.removeHeader('Content-Type');
  res.removeHeader('Content-Disposition');
  if (error.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ error: 'That already exists.' });
  }
  if (error.code === 'ER_NO_REFERENCED_ROW_2') {
    return res.status(400).json({ error: 'That refers to something that does not exist.' });
  }
  if (error.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'The file is too large.' });
  }
  if (error.code === 'ER_DATA_TOO_LONG') {
    return res.status(400).json({ error: 'One of the texts is too long.' });
  }
  if (error instanceof HttpError) {
    return res.status(error.status).json({ error: error.message });
  }
  if (error.name === 'MulterError') {
    return res.status(400).json({ error: error.message });
  }
  // Express and its helpers also throw. Their messages can name folders on the server, so they are not passed on.
  if (error.status && error.status < 500) {
    return res.status(error.status).json({ error: FROM_EXPRESS[error.status] ?? 'The request could not be read.' });
  }
  // Log the real problem, but do not show its details to the user.
  console.error(error);
  res.status(500).json({ error: 'Something went wrong on the server.' });
}
