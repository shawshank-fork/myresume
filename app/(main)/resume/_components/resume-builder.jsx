"use client"

import { saveResume } from "@/actions/resume";
import { resumeSchema } from "@/app/lib/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import useFetch from "@/hooks/use-fetch";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, Download, Edit, Loader2, Monitor, Save } from "lucide-react";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import EntryForm from "./entry-form";
import { entriesToMarkdown } from "@/app/lib/helper";
import { useUser } from "@clerk/nextjs";
import MDEditor from "@uiw/react-md-editor";
import { toast } from "sonner";

const ResumeBuilder = ({ initialContent }) => {
    const [activeTab, setActiveTab] = useState("edit");
    const [resumeMode, setResumeMode] = useState("preview");
    const [previewContent, setPreviewContent] = useState(initialContent);
    const { user } = useUser();
    const [isGenerating, setIsGenerating] = useState(false);

    const {
        control,
        register,
        handleSubmit,
        watch,
        formState: { errors },
    } = useForm({
        resolver: zodResolver(resumeSchema),
        defaultValues: {
            contactInfo: {},
            summary: "",
            skills: "",
            experience: [],
            education: [],
            projects: [],
        },
    });

    const {
        loading: isSaving,
        fn: saveResumeFn,
        data: saveResult,
        error: saveError,
    } = useFetch(saveResume);

    const formValues = watch();

    useEffect(() => {
        if(initialContent) setActiveTab("preview");
    }, [initialContent]);

    useEffect(() => {
        if(activeTab === "edit") {
            const newContent = getCombinedContent();
            setPreviewContent(newContent ? newContent : initialContent);
        }
    }, [formValues, activeTab]);

    const getContactMarkdown=()=>{
        const { contactInfo } = formValues;
        const parts = [];
        if (contactInfo.email) parts.push(`📧 ${contactInfo.email}`);
        if (contactInfo.mobile) parts.push(`📱 ${contactInfo.mobile}`);
        if (contactInfo.linkedin) parts.push(`💼 [LinkedIn](${contactInfo.linkedin})`);
        if (contactInfo.twitter) parts.push(`🐦 [Twitter](${contactInfo.twitter})`);
        if (contactInfo.github) parts.push(`💻 [Github](${contactInfo.github})`);    

        return parts.length > 0
          ? `## <div align="center">${user?.fullName || "Your Name"}</div>
            \n\n<div align="center">\n\n${parts.join(" | ")}\n\n</div>`
          : "";
    };

    const getCombinedContent = () => {
        const { summary, skills, experience, education, projects } = formValues;

        return [
            getContactMarkdown(),
            summary && `## Professional Summary\n\n${summary}`,
            skills && `## Skills\n\n${skills}`,
            entriesToMarkdown(experience, "Work Experience"),
            entriesToMarkdown(education, "Education"),
            entriesToMarkdown(projects, "Projects"),
        ]
          .filter(Boolean)
          .join("\n\n");
    };

    useEffect (() => {
        if(saveResult && !isSaving) {
            toast.success("Resume saved successfully!, Go get that job💪🏻");
        }
        if(saveError) {
            toast.error(saveError.message || "Failed to save the Resume");
        }
    }, [saveResult, saveError, isSaving]);

    const onSubmit = async () => {
        try {
            await saveResumeFn(previewContent);
        } catch (error) {
            console.error("Save Error:", error);
        }
    };

    const generatePDF = async () => {
        setIsGenerating(true);
        try {
            const element = document.getElementById("resume-pdf-content");
            if (!element) return;

            // Dynamically import for client-only execution
            const { default: html2canvas } = await import("html2canvas-pro");
            const { default: jsPDF } = await import("jspdf");

            // Clone your resume content into a hidden clean container
            const clone = element.cloneNode(true);
            clone.style.background = "white";
            clone.style.color = "black";
            clone.style.padding = "20px";
            clone.style.fontFamily = "Arial, sans-serif";
            clone.style.width = "210mm";
            clone.style.minHeight = "297mm";
            clone.style.position = "fixed";
            clone.style.top = "-9999px";
            clone.style.left = "0";
            clone.style.boxShadow = "none";
            clone.style.overflow = "hidden";

            document.body.appendChild(clone);

            // 💡 Grab link elements from the cloned version
            const links = [
                { key: "linkedin", url: formValues.contactInfo.linkedin },
                { key: "twitter", url: formValues.contactInfo.twitter },
                { key: "github", url: formValues.contactInfo.github },
            ].filter((l) => l.url);

            const linkPositions = links.map((link) => {
                const el = clone.querySelector(`a[href*="${link.url}"]`);
                if (!el) return null;
                const rect = el.getBoundingClientRect();
                return { ...link, rect };
            }).filter(Boolean);

            // Capture canvas (handles oklch/lab colors)
            const canvas = await html2canvas(clone, {
                scale: 2,
                backgroundColor: "#ffffff",
                useCORS: true,
                logging: false,
            });

            const pdf = new jsPDF("p", "mm", "a4");
            const pageWidth = pdf.internal.pageSize.getWidth();
            const pageHeight = (canvas.height * pageWidth) / canvas.width;

            const imgData = canvas.toDataURL("image/png");
            pdf.addImage(imgData, "PNG", 0, 0, pageWidth, pageHeight);

            // 🧭 Convert HTML coordinates → PDF coordinates
            const canvasRect = clone.getBoundingClientRect();
            const scaleX = pageWidth / canvasRect.width;
            const scaleY = pageHeight / canvasRect.height;

            // Add clickable PDF links where <a> tags are
            linkPositions.forEach(({ url, rect }) => {
                let x = (rect.left - canvasRect.left) * scaleX;
                let y = (rect.top - canvasRect.top) * scaleY;
                let width = rect.width * scaleX;
                let height = rect.height * scaleY;

                const verticalOffset = 7 * scaleY; // push down slightly
                const padding = 4 * scaleY;        // expand clickable area a bit
                y += verticalOffset;
                x -= padding / 2;
                width += padding;
                height += padding;

                if (/^https?:\/\//.test(url)) {
                    pdf.link(x, y, width, height, { url });
                }
            });

            pdf.save("resume.pdf");
            document.body.removeChild(clone);
        } catch (err) {
            console.error("PDF generation error:", err);
        } finally {
            setIsGenerating(false);
        }
    };




    return (
        <div className="space-y-4">
            <div className="flex flex-col md:flex-row justify-between items-center gap-2">
                <h1 className="font-bold gradient-title text-5xl md:text-6xl">
                    Resume Builder
                </h1>

                <div className="space-x-2">
                    <Button 
                      variant="destructive" 
                      onClick={onSubmit} 
                      disabled={isSaving}
                    >

                      {isSaving ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Saving...
                        </>
                      ) : (
                        <>
                          <Save className="h-4 w-4" />
                          Save
                        </>
                      )}  
                    </Button>
                    <Button onClick={generatePDF} disabled={isGenerating}>
                        {isGenerating ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Generating PDF...
                          </>
                        ) : (
                            <>
                              <Download className="h-4 w-4" />
                              Download PDF
                            </>
                        )}
                    </Button>
                </div>
            </div>

            <Tabs value={activeTab} onValueChange={setActiveTab}>
                <TabsList>
                    <TabsTrigger value="edit">Form</TabsTrigger>
                    <TabsTrigger value="preview">Markdown</TabsTrigger>
                </TabsList>
                <TabsContent value="edit">
                    <form className="space-y-8"> 
                        <div className="space-y-4">
                            <h3 className="text-lg font-medium">Contact Information</h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 border rounded-lg bg-muted/50">
                             <div className="space-y-2">
                                <label className="text-sm font-medium">Email</label>
                                <Input
                                   {...register("contactInfo.email")}
                                   type="email"
                                   placeholder="your@email.com"
                                   error={errors.contactInfo?.email} 
                                />

                                {errors.contactInfo?.email && (
                                    <p className="text-sm text-red-500">
                                        {errors.contactInfo.email.message}
                                    </p>
                                )}
                              </div>

                              <div className="space-y-2">
                                <label className="text-sm font-medium">Mobile Number</label>
                                <Input
                                   {...register("contactInfo.mobile")}
                                   type="tel"
                                   placeholder="+1 234 567 8900" 
                                />

                                {errors.contactInfo?.email && (
                                    <p className="text-sm text-red-500">
                                        {errors.contactInfo.mobile.message}
                                    </p>
                                )}
                              </div>

                              <div className="space-y-2">
                                <label className="text-sm font-medium">LinkedIn URL</label>
                                <Input
                                   {...register("contactInfo.linkedin")}
                                   type="url"
                                   placeholder="https://linkedin.com/in/your-profile"
                                />

                                {errors.contactInfo?.linkedin && (
                                    <p className="text-sm text-red-500">
                                        {errors.contactInfo.linkedin.message}
                                    </p>
                                )}
                              </div>

                              <div className="space-y-2">
                                <label className="text-sm font-medium">Twitter/X Profile</label>
                                <Input
                                   {...register("contactInfo.twitter")}
                                   type="url"
                                   placeholder="https://twitter.com/your-handle" 
                                />

                                {errors.contactInfo?.twitter && (
                                    <p className="text-sm text-red-500">
                                        {errors.contactInfo.twitter.message}
                                    </p>
                                )}
                              </div>

                              <div className="space-y-2">
                                <label className="text-sm font-medium">GitHub URL</label>
                                <Input
                                   {...register("contactInfo.github")}
                                   type="url"
                                   placeholder="https://github.com/your-handle"
                                />

                                {errors.contactInfo?.github && (
                                    <p className="text-sm text-red-500">
                                        {errors.contactInfo.github.message}
                                    </p>
                                )}
                              </div>
                            </div>
                        </div>

                        <div className="sapce-y-4">
                            <h3 className="text-lg font-medium">Professional Summary</h3>
                            <Controller
                              name="summary"
                              control={control}
                              render={({ field }) => (
                                <Textarea
                                   {...field}
                                   className="h-32"
                                   placeholder="Write a compelling professional summary..."
                                   error={errors.summary} 
                                />
                              )} 
                            />
                            {errors.summary && (
                                <p className="text-sm text-red-500">{errors.summary.message}</p>
                            )}
                        </div>

                        <div className="sapce-y-4">
                            <h3 className="text-lg font-medium">Skills</h3>
                            <Controller
                              name="skills"
                              control={control}
                              render={({ field }) => (
                                <Textarea
                                   {...field}
                                   className="h-32"
                                   placeholder="List your Key Skills..."
                                   error={errors.summary} 
                                />
                              )} 
                            />
                            {errors.skills && (
                                <p className="text-sm text-red-500">{errors.skills.message}</p>
                            )}
                        </div>

                        <div className="sapce-y-4">
                            <h3 className="text-lg font-medium">Work Experience</h3>
                            <Controller
                              name="experience"
                              control={control}
                              render={({ field }) => (
                                <EntryForm 
                                    type="Experience"
                                    entries={field.value}
                                    onChange={field.onChange}
                                />
                                
                              )} 
                            />
                            {errors.experience && (
                                <p className="text-sm text-red-500">{errors.experience.message}</p>
                            )}
                        </div> 

                        <div className="sapce-y-4">
                            <h3 className="text-lg font-medium">Education</h3>
                            <Controller
                              name="education"
                              control={control}
                              render={({ field }) => (
                                <EntryForm 
                                    type="Education"
                                    entries={field.value}
                                    onChange={field.onChange}
                                />
                                
                              )} 
                            />
                            {errors.education && (
                                <p className="text-sm text-red-500">{errors.education.message}</p>
                            )}
                        </div>

                        <div className="sapce-y-4">
                            <h3 className="text-lg font-medium">Projects</h3>
                            <Controller
                              name="projects"
                              control={control}
                              render={({ field }) => (
                                <EntryForm 
                                    type="projects"
                                    entries={field.value}
                                    onChange={field.onChange}
                                />
                                
                              )} 
                            />
                            {errors.projects && (
                                <p className="text-sm text-red-500">{errors.projects.message}</p>
                            )}
                        </div>    
                    </form>
                </TabsContent>
                <TabsContent value="preview">
                    <Button 
                       variant="link" 
                       type="button" 
                       className="mb-2"
                       onClick={() =>
                         setResumeMode(resumeMode === "preview" ? "edit" : "preview")
                       }
                    >
                       {resumeMode === "preview" ? (
                         <>
                           <Edit className="h-4 w-4" />
                           Edit Resume
                         </>
                       ) : (
                         <>
                           <Monitor className="h-4 w-4" />
                           Show Preview
                         </>
                       )} 
                    </Button>

                    {resumeMode !== "preview" && (
                        <div className="flex p-3 gap-2 items-center border-2 border-gray-400 text-gray-200 rounded mb-2">
                            <AlertTriangle className="h-5 w-5" />
                            <span className="text-sm">
                                You will lose edited markdown if you update the form data.
                            </span>
                        </div>
                    )}

                    <div id="resume-pdf" className="border rounded-lg">
                        <MDEditor
                          value={previewContent}
                          onChange={setPreviewContent}
                          height={800}
                          preview={resumeMode} 
                        />
                    </div>

                    {/* Hidden clean copy for PDF export */}
                    <div className="hidden">
                        <div id="resume-pdf-content">
                            <MDEditor.Markdown
                            source={previewContent}
                            style={{
                                background: "white",
                                color: "black",
                                padding: "20px",
                                fontFamily: "Arial, sans-serif",
                                lineHeight: "1.6",
                            }}
                            />
                        </div>
                    </div>

                </TabsContent>
            </Tabs>
        </div>
    );
};

export default ResumeBuilder;