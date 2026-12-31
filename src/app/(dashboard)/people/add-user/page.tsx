"use client"
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { logger } from "@/lib/logger";

import FormSectionHeader from "@/components/dashboard/people/FormSectionHeader";
import withPermissions from "@/components/permissions/permission-protected-routes";
import { isRoleActive, useGetAllRolesApi } from "@/queries/role/get-all-roles";
import { Department, useGetAllDepartmentsApi } from "@/queries/departments/get-all-departments";
import FormFieldSelect from "@/components/form fields/formFieldSelect";
import FormFieldInput from "@/components/form fields/formFieldInput";
import { UserFormData, userSchema } from "@/lib/schemas/schemas";
import { Form } from "@/components/ui/form";
import { useInviteUserApi } from "@/queries/users/invite-user";
import { useUpdateUserApi } from "@/queries/users/update-user";
import { useGetAUsersApi } from "@/queries/users/get-a-user";
import { useEffect, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { workspaceQueryKey } from "@/features/entity-workspace/store";
import { QUERY_KEYS } from "@/shared/lib/query/keys";
import toast from "react-hot-toast";
import { RoleMultiSelect } from "@/components/dashboard/people/RoleMultiSelect";

// Zod schema matching the API request body


interface _AddSingleUserProps {
    initialData?: Partial<UserFormData>; // For edit mode
    isEditing?: boolean;
}

function AddSingleUser() {
    const router = useRouter();
    const allRoles = useGetAllRolesApi();
    const allDepts = useGetAllDepartmentsApi();

    //id getter
    const searchparams = useSearchParams()
    const id = searchparams.get("id");
    const isEdit = !!id

    //user query
    const queryClient = useQueryClient();
    const user = useGetAUsersApi(id ?? "", { enabled: isEdit })
    //mutations
    const inviteUser = useInviteUserApi();
    const updateUser = useUpdateUserApi()

    const departmentOptions = useMemo(() => {
        return (
            allDepts?.data?.data
                .map((dept: Department) => ({
                    label: dept.departmentName || dept.name || "Unknown Department",
                    value: dept.departmentId.toString(),
                })) || []
        );
    }, [allDepts?.data?.data]);
    const form = useForm<UserFormData>({
        resolver: zodResolver(userSchema),
        defaultValues: {
            firstName: "",
            lastName: "",
            email: "",
            phone: "",
            location: "",
            cardIssued: false,
            jobTitle: "",
            departmentId: "",
            roleIds: [],
        },
    });
    const {
        handleSubmit,
        formState: { errors, isSubmitting },
        setValue,
        reset,
        control,
    } = form

    useEffect(() => {
        if (user?.data) {
            const data = user?.data.data
            logger.log({ data })
            reset({
                firstName: data.firstName,
                lastName: data.lastName,
                email: data.email,
                phone: data?.phone ? String(data.phone) : "",
                cardIssued: data?.cardIssued ?? false,
                jobTitle: data?.jobTitle ?? "",
                location: data?.location ?? "",
                departmentId: data?.departmentId ?? "",
                roleIds: data.companyRoles?.map((role) => role.roleId)
                    ?? (data.companyRole ? [data.companyRole.roleId] : []),
                id: data?.userId
            })
        }
    }, [user?.data, reset])


    const cardIssued = useWatch({ control, name: "cardIssued" });
    const location = useWatch({ control, name: "location" });
    const roleIds = useWatch({ control, name: "roleIds" }) ?? [];

    logger.log({ cardIssued })
    // Handle form submission
    const onSubmit = async (data: UserFormData) => {
        try {
            if (isEdit) {
                if (!data.id) throw new Error("Missing user ID for update");
                await updateUser.mutateAsync({ id: data.id, companyRoleIds: data.roleIds });
            } else {
                await inviteUser.mutateAsync(data);
            }

            await queryClient.invalidateQueries({
                queryKey: workspaceQueryKey(QUERY_KEYS.people.users()),
            });
            if (isEdit && id) {
                await queryClient.invalidateQueries({
                    queryKey: workspaceQueryKey(QUERY_KEYS.people.user(id)),
                });
            }

            toast.success(`User ${isEdit ? "Updated" : "Invited"}!`);


            router.push("/people");
        } catch (error) {
            logger.error("Error saving user:", error);
            // Handle error (show toast, set form error, etc.)
        }
    };

    // Helper function to handle Select changes
    const handleSelectChange = (field: keyof UserFormData) => (value: string) => {
        setValue(field, value, { shouldValidate: true });
    };

    return (
        <Form {...form}>
            <div className=" h-fit rounded-lg p-7 bg-sidebar-accent/20 border border-accent">

                <div className="max-w-[968px] space-y-10">
                    <div className="flex items-center gap-4">
                        <FormSectionHeader
                            title={isEdit ? "Edit User" : "Add Single User"}
                            description={isEdit ? "Update user information" : "Choose an option to invite a new user to Villeto"}
                        />
                    </div>

                    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 ">
                        <div>
                            <h3 className="mb-4 text-lg font-semibold">User Information</h3>
                            <div className="grid gap-6 md:grid-cols-2">

                                <FormFieldInput
                                    name="firstName"
                                    placeholder="Type first name"
                                    control={control}
                                    label="First Name"
                                />


                                <FormFieldInput
                                    name="lastName"
                                    placeholder="Type Last name"
                                    control={control}
                                    label="Last Name"
                                />
                                <FormFieldInput
                                    name="email"
                                    placeholder="Type email address"
                                    control={control}
                                    label="Email"
                                    type="email Address"
                                />
                                <FormFieldInput
                                    name="phone"
                                    placeholder="Type phone number"
                                    control={control}
                                    label="Phone Number"
                                    type="tel"
                                />

                                <div className="space-y-2">
                                    <Label>Roles</Label>
                                    <RoleMultiSelect
                                        value={roleIds}
                                        options={(allRoles.data?.data ?? [])
                                            .filter(isRoleActive)
                                            .filter(role => role.templateKey !== "owner")
                                            .slice()
                                            .sort((a, b) => (a.name || "").localeCompare(b.name || ""))
                                            .map((role) => ({
                                                id: role.roleId,
                                                label: role.name,
                                                description: role.description,
                                            }))}
                                        onChange={(ids) => setValue("roleIds", ids, {
                                            shouldValidate: true,
                                            shouldDirty: true,
                                        })}
                                        error={errors.roleIds?.message}
                                    />
                                </div>


                            </div>
                        </div>


                        <div>
                            <h3 className="mb-4 text-lg font-semibold">Work Information</h3>
                            <div className="grid gap-6 md:grid-cols-2">

                                <FormFieldSelect
                                    name="departmentId"
                                    placeholder="Select department"
                                    values={departmentOptions}
                                    control={control}
                                    label="Department"
                                />

                                <div className="space-y-2">
                                    <Label htmlFor="location">Location*</Label>
                                    <Select
                                        value={location}
                                        onValueChange={handleSelectChange("location")}
                                    >
                                        <SelectTrigger id="location" className="w-full">
                                            <SelectValue placeholder="Select location" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="New York City">New York City</SelectItem>
                                            <SelectItem value="San Francisco">San Francisco</SelectItem>
                                            <SelectItem value="Chicago">Chicago</SelectItem>
                                        </SelectContent>
                                    </Select>
                                    {errors.location && (
                                        <p className="text-sm text-red-600">{errors.location.message}</p>
                                    )}
                                </div>
                                <FormFieldInput
                                    name="jobTitle"
                                    placeholder="e.g Software Engineer"
                                    control={control}
                                    label="Job Title"
                                />

                            </div>
                        </div>

                        <div>
                            <h3 className="mb-4 text-lg font-semibold">Corporate Card</h3>
                            <div className="flex items-center justify-between rounded-lg border p-4">
                                <div>
                                    <p className="font-medium">Issue Corporate Card</p>
                                    <p className="text-sm text-muted-foreground">
                                        Automatically issue a corporate card upon account creation
                                    </p>
                                </div>
                                <Switch
                                    checked={cardIssued}
                                    onCheckedChange={(checked) =>
                                        setValue("cardIssued", checked, { shouldValidate: true })
                                    }
                                />
                            </div>
                        </div>

                        <div className="flex justify-end gap-3">
                            <Button
                                type="button"
                                variant="outline"
                                size={"md"}

                                onClick={() => router.push("/people")}
                                disabled={isSubmitting}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                className="px-7"
                                size={"md"}
                                disabled={isSubmitting}
                            >
                                {isSubmitting ? "Saving..." : (isEdit ? "Update User" : "Invite User")}
                            </Button>
                        </div>
                    </form>
                </div>

            </div >
        </Form>
    );
}

export default withPermissions(AddSingleUser, [{ resource: "user", action: "manage" }]);
