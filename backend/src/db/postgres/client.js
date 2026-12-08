const { Client } = require("pg");

const CHANNEL_BINDING_ERROR = Object.freeze({
  code: "PG_CHANNEL_BINDING_REQUIRED",
  message: "The PostgreSQL server did not offer SCRAM channel binding required by this connection."
});

class PostgresClient extends Client {
  constructor(config = {}) {
    super(config);
    this.requireChannelBinding = config.requireChannelBinding === true;
  }

  rejectUnboundAuthentication() {
    const error = Object.assign(new Error(CHANNEL_BINDING_ERROR.message), {
      code: CHANNEL_BINDING_ERROR.code
    });
    this.connection.emit("error", error);
  }

  _handleAuthCleartextPassword(message) {
    if (this.requireChannelBinding) return this.rejectUnboundAuthentication();
    return super._handleAuthCleartextPassword(message);
  }

  _handleAuthMD5Password(message) {
    if (this.requireChannelBinding) return this.rejectUnboundAuthentication();
    return super._handleAuthMD5Password(message);
  }

  _handleAuthSASL(message) {
    const mechanisms = message?.mechanisms;
    if (
      this.requireChannelBinding &&
      (!Array.isArray(mechanisms) || !mechanisms.includes("SCRAM-SHA-256-PLUS"))
    ) {
      return this.rejectUnboundAuthentication();
    }
    return super._handleAuthSASL(message);
  }
}

module.exports = { CHANNEL_BINDING_ERROR, PostgresClient };
