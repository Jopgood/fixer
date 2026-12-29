//! Photos that look alike, such as several goes at the same shot, so a person can choose
//! between them.

use super::Library;
use crate::error::Result;
use crate::media::{self, Look};
use serde::Serialize;
use std::collections::HashMap;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::thread;

/// How far apart photos in a group can be, from the closest match to the loosest. Two goes at one shot
/// are mostly within 0.35, the same scene from nearer or further within 0.6, and different things 0.7 up.
const LEVELS: [f32; 3] = [0.3, 0.45, 0.6];

const THREADS: usize = 4;

#[derive(Debug, Serialize)]
pub struct Similar {
    /// Groups of two or more photo ids at each of `LEVELS`. Any others are like none of the rest.
    groups: [Vec<Vec<i64>>; LEVELS.len()],
    sharpness: HashMap<i64, f32>,
}

impl Library {
    /// Group the photos with these ids, looking first at any that are new. Groups, and the photos in
    /// them, stay in the order of `ids`.
    pub fn similar(&self, ids: &[i64], progress: impl Fn(usize, usize) + Sync) -> Result<Similar> {
        self.look_at(ids, progress)?;
        let looks = self.index.looks(ids)?;
        Ok(Similar {
            groups: LEVELS.map(|within| groups(&looks, within)),
            sharpness: looks.iter().map(|(id, look)| (*id, look.sharpness)).collect(),
        })
    }

    fn look_at(&self, ids: &[i64], progress: impl Fn(usize, usize) + Sync) -> Result<()> {
        let todo = self.index.without_look(ids)?;
        let (next, done) = (AtomicUsize::new(0), AtomicUsize::new(0));
        let work = || -> Result<()> {
            while let Some((path, hash)) = todo.get(next.fetch_add(1, Ordering::Relaxed)) {
                // One that can't be read is left out of the groups, and tried again next time.
                match self.image(&self.vault.path.join(path), hash).and_then(|image| media::look(&image)) {
                    Ok(look) => self.index.set_look(hash, &look)?,
                    Err(e) => eprintln!("similar photos: {path}: {e}"),
                }
                progress(done.fetch_add(1, Ordering::Relaxed) + 1, todo.len());
            }
            Ok(())
        };
        thread::scope(|scope| {
            let threads: Vec<_> = (0..THREADS.min(todo.len())).map(|_| scope.spawn(work)).collect();
            threads.into_iter().try_for_each(|thread| thread.join().expect("looking at photos panicked"))
        })
    }
}

/// Each photo joins the group it's nearest to on average, if that's near enough, or starts its own.
fn groups(looks: &[(i64, Look)], within: f32) -> Vec<Vec<i64>> {
    struct Group {
        ids: Vec<i64>,
        mean: Vec<f32>,
    }
    let mut groups: Vec<Group> = Vec::new();
    for (id, Look { likeness, .. }) in looks {
        let nearest = groups
            .iter_mut()
            .map(|group| (dot(&group.mean, likeness), group))
            .max_by(|(a, _), (b, _)| a.total_cmp(b));
        match nearest {
            // For vectors of length 1, this is the mean of the squared distances to the group's photos.
            Some((alike, group)) if 2.0 - 2.0 * alike <= within * within => {
                group.ids.push(*id);
                let count = group.ids.len() as f32;
                for (mean, x) in group.mean.iter_mut().zip(likeness) {
                    *mean += (x - *mean) / count;
                }
            }
            _ => groups.push(Group { ids: vec![*id], mean: likeness.clone() }),
        }
    }
    groups.into_iter().map(|group| group.ids).filter(|ids| ids.len() > 1).collect()
}

/// In lanes, which the compiler can work out side by side: a big import compares millions of these.
fn dot(a: &[f32], b: &[f32]) -> f32 {
    let mut lanes = [0.0; 16];
    for (a, b) in a.chunks(16).zip(b.chunks(16)) {
        for (lane, (a, b)) in lanes.iter_mut().zip(a.iter().zip(b)) {
            *lane += a * b;
        }
    }
    lanes.iter().sum()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::library::ImportOptions;
    use crate::library::test_support::{copy_fixture, new_library};

    /// A photo at this angle on a circle, so that angles stand for how alike photos are.
    fn at(id: i64, degrees: f32) -> (i64, Look) {
        let (y, x) = degrees.to_radians().sin_cos();
        (id, Look { likeness: vec![x, y], sharpness: 1.0 })
    }

    #[test]
    fn groups_in_order_and_leaves_out_the_rest() {
        let looks = [at(1, 0.0), at(2, 90.0), at(3, 5.0), at(4, 180.0), at(5, 93.0), at(6, 2.0)];
        assert_eq!(groups(&looks, 0.3), [vec![1, 3, 6], vec![2, 5]]);
        assert!(groups(&[], 0.3).is_empty());
    }

    #[test]
    fn a_slow_pan_is_not_all_one_group() {
        let looks: Vec<_> = (0..10_i16).map(|i| at(i.into(), f32::from(i) * 15.0)).collect();
        let found = groups(&looks, 0.45);
        assert!(found.len() > 1, "{found:?}");
        assert!(found.iter().all(|ids| ids.len() < 5), "{found:?}");
    }

    #[test]
    fn a_photo_joins_the_nearest_group() {
        let looks = [at(1, 0.0), at(2, 40.0), at(3, 25.0), at(4, 10.0)];
        assert_eq!(groups(&looks, 0.45), [vec![1, 4], vec![2, 3]]);
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn looks_at_each_photo_once() {
        let (tmp, library) = new_library();
        let scans = copy_fixture("scans", &tmp.path().join("scans"));
        library.import(&scans, &ImportOptions::default(), |_, _| {}).unwrap();
        let ids: Vec<i64> = library.assets().unwrap().iter().map(|asset| asset.id).collect();
        let similar = || {
            let steps = AtomicUsize::new(0);
            let similar = library.similar(&ids, |_, _| {
                steps.fetch_add(1, Ordering::Relaxed);
            });
            (similar.unwrap(), steps.into_inner())
        };

        let (first, looked_at) = similar();
        assert_eq!((first.sharpness.len(), looked_at), (3, 3));
        let (again, looked_at) = similar();
        assert_eq!((again.groups, looked_at), (first.groups, 0));
    }

    #[test]
    fn a_photo_that_cannot_be_read_is_in_no_group() {
        let (tmp, library) = new_library();
        let scans = copy_fixture("scans", &tmp.path().join("scans"));
        library.import(&scans, &ImportOptions::default(), |_, _| {}).unwrap();
        let assets = library.assets().unwrap();
        std::fs::remove_file(library.vault.path.join(&assets[0].path)).unwrap();
        let ids: Vec<i64> = assets.iter().map(|asset| asset.id).collect();

        let similar = library.similar(&ids, |_, _| {}).unwrap();
        assert!(!similar.sharpness.contains_key(&ids[0]));
        assert!(similar.groups.iter().flatten().flatten().all(|id| *id != ids[0]));
    }
}
