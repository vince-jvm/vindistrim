import unittest
from email.message import Message
from pathlib import Path
import tempfile
from unittest.mock import patch

from app import _download, _simple_ffmpeg_args, _split_subtitle_phrases, _subtitle_intervals, _wrap_text, validate_media_url, validate_upload_url


class RendererValidationTests(unittest.TestCase):
    def setUp(self):
        self.base_url = 'https://demo.supabase.co'
        self.user_id = '11111111-1111-4111-8111-111111111111'
        self.project_id = '22222222-2222-4222-8222-222222222222'
        self.render_id = '33333333-3333-4333-8333-333333333333'

    def test_allows_owner_scoped_private_product_photo(self):
        url = f'{self.base_url}/storage/v1/object/sign/marketing-studio/{self.user_id}/{self.project_id}/photo.png?token=one-time'
        self.assertEqual(validate_media_url(url, self.base_url, self.user_id, self.project_id), url)

    def test_allows_owner_scoped_private_source_video(self):
        url = f'{self.base_url}/storage/v1/object/sign/marketing-studio/{self.user_id}/{self.project_id}/source.mp4?token=one-time'
        self.assertEqual(validate_media_url(url, self.base_url, self.user_id, self.project_id), url)

    def test_rejects_external_media_and_another_users_asset(self):
        with self.assertRaises(ValueError):
            validate_media_url('http://127.0.0.1/admin', self.base_url, self.user_id, self.project_id)
        url = f'{self.base_url}/storage/v1/object/sign/marketing-studio/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/{self.project_id}/photo.png?token=other'
        with self.assertRaises(ValueError):
            validate_media_url(url, self.base_url, self.user_id, self.project_id)

    def test_restricts_signed_mp4_upload_to_the_job_path(self):
        path = f'/storage/v1/object/upload/sign/marketing-studio/{self.user_id}/{self.project_id}/{self.render_id}.mp4'
        url = f'{self.base_url}{path}?token=one-time'
        self.assertEqual(validate_upload_url(url, self.base_url, self.user_id, self.project_id, self.render_id), url)
        with self.assertRaises(ValueError):
            validate_upload_url(url.replace(self.project_id, self.user_id), self.base_url, self.user_id, self.project_id, self.render_id)

    def test_wraps_copy_into_template_lines(self):
        self.assertEqual(_wrap_text('Fresh bread made for your family', 12, 2), 'Fresh bread\nmade for')

    def test_splits_narration_into_readable_subtitle_phrases(self):
        phrases = _split_subtitle_phrases('Fresh food, made nearby. Order today from our shop!')
        self.assertEqual(phrases, ['Fresh food,', 'made nearby.', 'Order today from our shop!'])

    def test_subtitle_timing_is_ordered_and_fits_video(self):
        intervals = _subtitle_intervals('Fresh food made nearby. Order today from our shop!', 15)
        self.assertTrue(intervals)
        self.assertEqual(intervals[0][1], 0)
        self.assertLessEqual(intervals[-1][2], 15)
        self.assertTrue(all(start < end for _, start, end in intervals))

    def test_simple_video_export_uses_uploaded_video_and_music_without_ad_overlays(self):
        args = _simple_ffmpeg_args(Path('source.mp4'), [], Path('music.mp3'), 15, 'portrait', Path('output.mp4'))
        command = ' '.join(args)
        self.assertIn('crop=1080:1920', command)
        self.assertIn('volume=1', command)
        self.assertIn('-map [outv]', command)
        self.assertIn('-map [outa]', command)
        self.assertNotIn('drawtext', command)

    def test_joined_clips_trim_each_source_then_concatenate_in_order(self):
        clips = [(Path('first.mp4'), 2.0, 5.5), (Path('second.mp4'), 0.5, 4.0)]
        args = _simple_ffmpeg_args(None, [], Path('music.mp3'), 7.0, 'portrait', Path('output.mp4'), clips)
        command = ' '.join(args)
        self.assertIn('trim=start=2.000:end=5.500', command)
        self.assertIn('trim=start=0.500:end=4.000', command)
        self.assertIn('concat=n=2:v=1:a=0', command)
        self.assertLess(command.index('first.mp4'), command.index('second.mp4'))

    def test_simple_photo_export_builds_full_frame_slideshow(self):
        args = _simple_ffmpeg_args(None, [Path('one.png'), Path('two.png')], Path('music.mp3'), 15, 'square', Path('output.mp4'))
        command = ' '.join(args)
        self.assertIn('crop=1080:1080', command)
        self.assertIn('concat=n=2:v=1:a=0', command)
        self.assertIn('trim=duration=7.500', command)

    def test_audio_wildcard_accepts_unlisted_audio_mime_types(self):
        class Response:
            headers = Message()
            headers['Content-Type'] = 'audio/flac'

            def __init__(self):
                self.read_count = 0

            def __enter__(self):
                return self

            def __exit__(self, *_args):
                return False

            def read(self, _size):
                self.read_count += 1
                return b'audio-data' if self.read_count == 1 else b''

        with patch('app.urllib.request.urlopen', return_value=Response()):
            with tempfile.TemporaryDirectory() as directory:
                self.assertTrue(_download('https://assets.example/audio', Path(directory) / 'audio.flac', 1024, ('audio/*',)))


if __name__ == '__main__':
    unittest.main()