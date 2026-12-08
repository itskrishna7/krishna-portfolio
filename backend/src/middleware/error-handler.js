const notFound = (_request, response) => {
  response.status(404).json({
    error: {
      code: "NOT_FOUND",
      message: "The requested resource was not found."
    }
  });
};

const errorHandler = (error, _request, response, _next) => {
  if (response.headersSent) return;

  const status = Number.isInteger(error.statusCode) && error.statusCode >= 400 && error.statusCode < 600
    ? error.statusCode
    : 500;
  if (status >= 500) {
    console.error("Request failed:", error.code || "INTERNAL_ERROR");
  }
  response.status(status).json({
    error: {
      code: status === 500 ? "INTERNAL_ERROR" : error.code || "REQUEST_ERROR",
      message: status === 500 ? "An unexpected error occurred." : error.message
    }
  });
};

module.exports = { errorHandler, notFound };
