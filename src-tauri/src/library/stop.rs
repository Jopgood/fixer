use std::sync::atomic::{AtomicUsize, Ordering};

/// Stops the jobs running or waiting to run, but none started afterwards. Nothing has to
/// be reset between jobs, so one can't be stopped by a request meant for another.
#[derive(Default)]
pub(super) struct Stop(AtomicUsize);

impl Stop {
    pub fn request(&self) {
        self.0.fetch_add(1, Ordering::Relaxed);
    }

    /// Call when a job starts: says whether it has been asked to stop since.
    pub fn requested(&self) -> impl Fn() -> bool + '_ {
        let started = self.0.load(Ordering::Relaxed);
        move || self.0.load(Ordering::Relaxed) != started
    }
}

#[cfg(test)]
mod tests {
    use super::Stop;

    #[test]
    fn stops_what_has_started_and_nothing_later() {
        let stop = Stop::default();
        let running = stop.requested();
        assert!(!running());
        stop.request();
        let next = stop.requested();
        assert!(running() && !next());
        stop.request();
        assert!(running() && next());
    }
}
