-- Separate database for integration and e2e tests, so they never touch development data.
CREATE DATABASE kinesia_test OWNER kinesia;
