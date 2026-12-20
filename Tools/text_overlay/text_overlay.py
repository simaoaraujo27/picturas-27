import datetime
import json
import sys

import pytz

import utils.env as env
from utils.img_handler import Img_Handler
from utils.text_effect import InvalidTextOverlay, apply_text_overlay
from utils.tool_msg import ToolMSG


class TextOverlay:
    def __init__(self):
        self._img_handler = Img_Handler()
        self._tool_msg = ToolMSG(
            'picturas-text-overlay-tool-ms',
            'text_overlay',
            env.RABBITMQ_HOST,
            env.RABBITMQ_PORT,
            env.RABBITMQ_USERNAME,
            env.RABBITMQ_PASSWORD,
        )
        self._counter = 0
        self._codes = {
            'wrong_procedure': 3100,
            'invalid_parameters': 3101,
            'error_processing': 3102,
        }

    def add_text_overlay(self, img_path, output_path, params):
        img = self._img_handler.get_img(img_path)
        out = apply_text_overlay(img, params)
        self._img_handler.store_img(out, output_path)

    def _send_error(self, msg_id, resp_msg_id, timestamp, code, message, img_path):
        cur_timestamp = datetime.datetime.now(pytz.utc)
        processing_time = (cur_timestamp - timestamp).total_seconds() * 1000
        self._tool_msg.send_msg(
            msg_id, resp_msg_id, cur_timestamp.isoformat(), 'error',
            processing_time, None, code, message, img_path,
        )

    def text_overlay_callback(self, ch, method, properties, body):
        info = json.loads(body.decode())
        msg_id = info['messageId']
        timestamp = datetime.datetime.fromisoformat(info['timestamp'])
        procedure = info['procedure']
        parameters = info.get('parameters') or {}
        img_path = parameters.get('inputImageURI')
        store_img_path = parameters.get('outputImageURI')

        resp_msg_id = f'text_overlay-{self._counter}-{msg_id}'
        self._counter += 1

        if procedure != 'text_overlay':
            self._send_error(
                msg_id, resp_msg_id, timestamp, self._codes['wrong_procedure'],
                "The procedure received does not fit into this tool", img_path,
            )
            return

        params = {
            key: parameters.get(key)
            for key in ('text', 'position', 'fontSize', 'color', 'opacity')
        }
        try:
            self.add_text_overlay(img_path, store_img_path, params)
            cur_timestamp = datetime.datetime.now(pytz.utc)
            processing_time = (cur_timestamp - timestamp).total_seconds() * 1000
            self._tool_msg.send_msg(
                msg_id, resp_msg_id, cur_timestamp.isoformat(), 'success',
                processing_time, store_img_path,
            )
        except InvalidTextOverlay as e:
            self._send_error(
                msg_id, resp_msg_id, timestamp, self._codes['invalid_parameters'],
                str(e), img_path,
            )
        except Exception:
            self._send_error(
                msg_id, resp_msg_id, timestamp, self._codes['error_processing'],
                "An error occured while processing the request", img_path,
            )

    def exec(self, args):
        while True:
            self._tool_msg.read_msg(self.text_overlay_callback)


if __name__ == "__main__":
    TextOverlay().exec(sys.argv)
