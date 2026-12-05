/** Central error handler — keep responses uniform. */
const errorHandler = (err, req, res, _next) => {
  console.error("[error]", err.message);
  const status = err.status || 500;
  res.status(status).json({
    success: false,
    message:
      status === 500
        ? "Internal server error"
        : err.message || "Request failed",
  });
};

const notFound = (req, res) => {
  res.status(404).json({ success: false, message: "Endpoint not found" });
};

module.exports = { errorHandler, notFound };
