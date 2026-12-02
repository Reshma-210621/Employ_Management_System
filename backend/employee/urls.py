
from django.urls import path, include
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import (
    TokenObtainPairView,
    TokenRefreshView,
)

from .views import EmployeeViewSet, RegisterView


# Create one router
router = DefaultRouter()

# Register Employee API
router.register("employee", EmployeeViewSet, basename="employee")


urlpatterns = [
    path("", include(router.urls)),

    # User registration
    path("register/", RegisterView.as_view(), name="register"),

    # User login
    path("login/", TokenObtainPairView.as_view(), name="token_obtain_pair"),

    # Refresh JWT token
    path("token/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
]
