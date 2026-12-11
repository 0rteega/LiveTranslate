import os
from pathlib import Path
import sys
import unittest
from unittest.mock import Mock, call, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from inference_device import initialize_model


class InferenceDeviceTests(unittest.TestCase):
    def setUp(self):
        env = patch.dict(os.environ, {"LIVETRANSLATE_DEVICE": "auto"})
        env.start()
        self.addCleanup(env.stop)
        self.available = Mock(return_value=True)
        self.load = Mock(side_effect=lambda device: device)
        self.clear = Mock()

    def initialize(self):
        return initialize_model("test model", "cuda:0", self.available, self.load, self.clear)

    def test_prefers_cuda(self):
        self.assertEqual(self.initialize(), "cuda:0")
        self.load.assert_called_once_with("cuda:0")

    def test_unavailable_cuda_loads_cpu(self):
        self.available.return_value = False
        self.assertEqual(self.initialize(), "cpu")
        self.load.assert_called_once_with("cpu")
        self.clear.assert_not_called()

    def test_cuda_failure_retries_on_cpu_even_if_cleanup_fails(self):
        self.load.side_effect = [RuntimeError("CUDA out of memory"), "cpu"]
        self.clear.side_effect = RuntimeError("CUDA driver unavailable")
        self.assertEqual(self.initialize(), "cpu")
        self.assertEqual(self.load.call_args_list, [call("cuda:0"), call("cpu")])
        self.clear.assert_called_once()

    def test_cpu_override_skips_cuda_probe(self):
        with patch.dict(os.environ, {"LIVETRANSLATE_DEVICE": "cpu"}):
            self.assertEqual(self.initialize(), "cpu")
        self.available.assert_not_called()

    def test_cpu_failure_surfaces(self):
        self.available.return_value = False
        self.load.side_effect = ValueError("invalid checkpoint")
        with self.assertRaisesRegex(ValueError, "invalid checkpoint"):
            self.initialize()
