const createApplicationFromForm = require("./createApplicationFromForm");

exports.handler = async (event, context) => {
  const normalizedEvent = {
    ...event,
    httpMethod: event?.httpMethod || "POST",
    body: typeof event?.body === "string"
      ? event.body
      : JSON.stringify(event?.body || {})
  };

  return createApplicationFromForm.handler(normalizedEvent, context);
};
