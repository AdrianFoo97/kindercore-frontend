import '@testing-library/jest-dom';

// The tests run on a device clock that is not Malaysia's — UTC, as on GitHub's runners. The app shows Malaysian days and
// times whatever zone the device is in, so a date shown without `timeZone: 'Asia/Kuala_Lumpur'` must fail here too, not
// pass on a laptop in Malaysia and fail only on GitHub. Set before each test file loads the app, so formatters made when a
// module loads use it as well.
process.env.TZ = 'UTC';
