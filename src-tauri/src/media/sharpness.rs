/// About a fiftieth of the picture's width, small enough that a face or an eye fills one.
const TILE: usize = 40;

/// How much fine detail the sharpest part of a grey picture has. Only that part, as the background
/// of a sharp portrait is a blur.
pub fn sharpness(grey: &[u8], width: usize) -> f32 {
    let height = grey.len() / width.max(1);
    if width < 3 || height < 3 {
        return 0.0;
    }
    let mean = grey.iter().map(|&p| f64::from(p)).sum::<f64>() / grey.len() as f64;
    let contrast = grey.iter().map(|&p| (f64::from(p) - mean).powi(2)).sum::<f64>() / grey.len() as f64;
    if contrast < 1.0 {
        return 0.0;
    }

    let at = |x: usize, y: usize| i64::from(grey[y * width + x]);
    let mut tiles = Vec::new();
    for top in (1..height - 1).step_by(TILE) {
        for left in (1..width - 1).step_by(TILE) {
            let (mut sum, mut squares, mut count) = (0, 0, 0);
            for y in top..(top + TILE).min(height - 1) {
                for x in left..(left + TILE).min(width - 1) {
                    let edge = 4 * at(x, y) - at(x - 1, y) - at(x + 1, y) - at(x, y - 1) - at(x, y + 1);
                    sum += edge;
                    squares += edge * edge;
                    count += 1;
                }
            }
            let (sum, squares, count) = (sum as f64, squares as f64, f64::from(count));
            tiles.push(squares / count - (sum / count).powi(2));
        }
    }
    tiles.sort_by(|a, b| b.total_cmp(a));
    let sharpest = &tiles[..tiles.len().div_ceil(10)];
    // Against the picture's own contrast, or a brighter exposure would count as a sharper one.
    (sharpest.iter().sum::<f64>() / sharpest.len() as f64 / contrast) as f32
}

#[cfg(test)]
mod tests {
    use super::*;

    const WIDTH: usize = 200;

    /// Stripes that go from dark to light, and back, over `edge` pixels.
    fn stripes(edge: f32, light: f32) -> Vec<u8> {
        let pixel = |x: usize| {
            let from_edge = (x % 20).abs_diff(10) as f32 - 5.0;
            light * (0.5 + from_edge / edge).clamp(0.0, 1.0)
        };
        (0..WIDTH * WIDTH).map(|i| pixel(i % WIDTH) as u8).collect()
    }

    #[test]
    fn a_softer_picture_is_less_sharp() {
        assert!(sharpness(&stripes(1.0, 200.0), WIDTH) > 1.5 * sharpness(&stripes(4.0, 200.0), WIDTH));
    }

    #[test]
    fn exposure_makes_little_difference() {
        let (dark, light) = (sharpness(&stripes(1.0, 100.0), WIDTH), sharpness(&stripes(1.0, 200.0), WIDTH));
        assert!((dark / light - 1.0).abs() < 0.05, "{dark} and {light}");
    }

    #[test]
    fn nothing_to_see_is_not_sharp() {
        assert_eq!(sharpness(&[128; 100 * 100], 100), 0.0);
        assert_eq!(sharpness(&[], 0), 0.0);
    }
}
