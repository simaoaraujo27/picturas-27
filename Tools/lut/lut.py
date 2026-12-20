import datetime
import json
import sys

import pytz

import utils.env as env
from utils.img_handler import Img_Handler
from utils.lut_effect import InvalidLut, apply_lut
from utils.tool_msg import ToolMSG


class Lut:
    def __init__(self):
        self._img_handler = Img_Handler()
        self._tool_msg = ToolMSG(
            'picturas-lut-tool-ms',
            'lut',
            env.RABBITMQ_HOST,
            env.RABBITMQ_PORT,
            env.RABBITMQ_USERNAME,
            env.RABBITMQ_PASSWORD,
        )
        self._counter = 0
        self._codes = {
            'wrong_procedure': 3200,
            'invalid_parameters': 3201,
            'error_processing': 3202,
        }

    def add_lut(self, img_path, output_path, params):
        img = self._img_handler.get_img(img_path)
        out = apply_lut(img, params)
        self._img_handler.store_img(out, output_path)

    def _send_error(self, msg_id, resp_msg_id, timestamp, code, message, img_path):
        cur_timestamp = datetime.datetime.now(pytz.utc)
        processing_time = (cur_timestamp - timestamp).total_seconds() * 1000
        self._tool_msg.send_msg(
            msg_id, resp_msg_id, cur_timestamp.isoformat(), 'error',
            processing_time, None, code, message, img_path,
        )

    def lut_callback(self, ch, method, properties, body):
        info = json.loads(body.decode())
        msg_id = info['messageId']
        timestamp = datetime.datetime.fromisoformat(info['timestamp'])
        procedure = info['procedure']
        parameters = info.get('parameters') or {}
        img_path = parameters.get('inputImageURI')
        store_img_path = parameters.get('outputImageURI')

        resp_msg_id = f'lut-{self._counter}-{msg_id}'
        self._counter += 1

        if procedure != 'lut':
            self._send_error(
                msg_id, resp_msg_id, timestamp, self._codes['wrong_procedure'],
                "The procedure received does not fit into this tool", img_path,
            )
            return

        params = {
            key: parameters.get(key)
            for key in ('preset', 'intensity')
        }
        try:
            self.add_lut(img_path, store_img_path, params)
            cur_timestamp = datetime.datetime.now(pytz.utc)
            processing_time = (cur_timestamp - timestamp).total_seconds() * 1000
            self._tool_msg.send_msg(
                msg_id, resp_msg_id, cur_timestamp.isoformat(), 'success',
                processing_time, store_img_path,
            )
        except InvalidLut as e:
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
            self._tool_msg.read_msg(self.lut_callback)


if __name__ == "__main__":
    Lut().exec(sys.argv)
