from functools import wraps
from flask import jsonify
from flask_jwt_extended import verify_jwt_in_request, get_jwt
from models.models import User


def role_required(allowed_roles):
    def wrapper(fn):
        @wraps(fn)
        def decorator(*args, **kwargs):
            verify_jwt_in_request()
            claims = get_jwt()
            user_id = claims.get("sub")
            user = User.query.get(int(user_id))
            if not user or user.status != "Active":
                return jsonify({"error": "Account is deactivated or blacklisted"}), 403
            if claims.get("role") not in allowed_roles:
                return jsonify({"error": "Unauthorized role access"}), 403
            return fn(*args, **kwargs)
        return decorator
    return wrapper