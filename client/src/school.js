// The address says which school this is: /school1/homework is the homework page of school1.
export const SCHOOL = window.location.pathname.split('/')[1];

// The address of a file or stream on the server, for links and pictures.
export const serverUrl = (path) => `/api/${SCHOOL}${path}`;
